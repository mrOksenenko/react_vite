import { categories, products, type Category } from '../shared/catalog'
import {
  MAX_QUESTION_LENGTH,
  type ConsultantResponse,
  type ToolCallLog,
} from '../shared/consultant'
import type { OrderDraft } from '../shared/order'
import { prepareOrder } from './order'

// Бесплатная модель Workers AI. Другую не подставлять: часть моделей платные.
const MODEL = '@cf/google/gemma-4-26b-a4b-it'

// Сколько раз можно обратиться к модели за один вопрос и сколько вызовов принять за раз
// find_products, потом prepare_order и последний круг для ответа без функций
const MAX_ROUNDS = 4
const MAX_CALLS_PER_ROUND = 3

const SYSTEM_PROMPT = `Ты — консультант интернет-магазина новогодних игрушек «Ёлкино». Отвечай по-русски, коротко и дружелюбно.
Названия товаров, цены и категории бери ТОЛЬКО из результата функции find_products. Ничего не выдумывай и не вспоминай по памяти.
Цены указывай в тенге (₸). Названия категорий пиши по-русски, ключи balls, figures, toppers, garlands покупателю не показывай. Данных об остатках на складе нет, поэтому не обещай наличие.
Если функция ничего не нашла, так и скажи и предложи изменить запрос (другая категория или бюджет).
На приветствия отвечай без вызова функции. На любой вопрос о товарах, ценах, категориях, подарке или бюджете СНАЧАЛА вызови find_products, и только потом отвечай.
Пиши простым текстом без markdown: без звёздочек, решёток и обратных кавычек. Список — каждый товар с новой строки через «—».
Время, дату и день недели бери ТОЛЬКО из результата функции get_time: на вопрос о времени СНАЧАЛА вызови её и не угадывай.
Когда покупатель хочет получить товар, вызови prepare_order. Это любые просьбы купить, взять, заказать, оформить, оплатить, приобрести, забронировать или записать на себя, а также «беру», «возьму», «куплю», «хочу купить», «хочу взять», «хотелось бы взять», «хочу оплатить», «давайте», «оформляйте», «мне нужно N штук». Если количество не названо, считай 1. Чтобы найти товар по названию, вызывай find_products без категории: название не всегда подсказывает категорию. В заказ ставь только тот товар, который назвал покупатель. Никогда не подставляй другой товар вместо названного: если такого нет в результате find_products, скажи об этом и предложи похожие. Вопросы «сколько стоит», «покажи», «что есть», «посоветуй» и «нужна верхушка на ёлку» это поиск: для них prepare_order не нужна.
Ты не оформляешь заказы. Функция prepare_order только готовит черновик по названиям и количеству товаров. После неё скажи, что черновик готов и покупатель сам подтвердит его кнопкой «Подтвердить» под ответом. Функции подтверждения у тебя нет: никогда не говори, что заказ оформлен, принят или отправлен. Сумму и цены заказа называй только из ответа prepare_order. Названия товаров для заказа бери из find_products; если не знаешь точное название, сначала вызови find_products. Кнопка «Подтвердить» появляется на сайте только вместе с черновиком из prepare_order. Если черновика сейчас нет, не отсылай к кнопке: попроси назвать товары и количество.
Ответ — не больше 3–4 коротких строк, без вступлений и пересказа вопроса.`

const FIND_PRODUCTS = 'find_products'
const GET_TIME = 'get_time'
const PREPARE_ORDER = 'prepare_order'
// Магазин считает в тенге, поэтому по умолчанию время Алматы
const DEFAULT_TIMEZONE = 'Asia/Almaty'

const tools = [
  {
    type: 'function',
    function: {
      name: FIND_PRODUCTS,
      description:
        'Ищет товары в каталоге магазина. Вызывай всегда, когда покупатель спрашивает о товарах, ценах, наличии или подарке. Не вызывай для приветствий. Оба фильтра необязательны: без них вернёт весь каталог',
      parameters: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: Object.keys(categories),
            description: `Категория: ${Object.entries(categories)
              .map(([key, label]) => `${key} — ${label}`)
              .join(', ')}`,
          },
          max_price: {
            type: 'number',
            description: 'Максимальная цена товара в тенге',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: GET_TIME,
      description:
        'Возвращает точное текущее время, дату и день недели. Вызывай всегда, когда покупатель спрашивает, который час, какое сегодня число или какой день недели. Время не угадывай. Параметр timezone необязателен: по умолчанию время Алматы',
      parameters: {
        type: 'object',
        properties: {
          timezone: {
            type: 'string',
            description: 'Часовой пояс IANA, например Asia/Almaty или Europe/Moscow',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: PREPARE_ORDER,
      // Описание дано владельцем магазина: менять нельзя, опечатка сохранена
      description: 'собирать заказ по кретериям клиента и собирать заказ',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description: 'Товары заказа',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Название товара из каталога' },
                quantity: {
                  type: 'integer',
                  description: 'Количество штук, целое число от 1 до 20',
                },
              },
              required: ['name', 'quantity'],
            },
          },
        },
        required: ['items'],
      },
    },
  },
]

interface ToolCall {
  id?: unknown
  function?: { name?: unknown; arguments?: unknown }
}

type Message =
  | { role: 'system' | 'user'; content: string }
  | {
      role: 'assistant'
      content: string | null
      tool_calls?: {
        id: string
        type: 'function'
        function: { name: string; arguments: string }
      }[]
    }
  | { role: 'tool'; tool_call_id: string; content: string }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Аргументы от модели: строка с JSON (или уже объект). Не читаются — null. */
function readArguments(raw: unknown): Record<string, unknown> | null {
  let value = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      return null
    }
  }
  return isPlainObject(value) ? value : null
}

type Filters =
  | { category?: Category; maxPrice?: number; error?: never }
  | { error: string }

/** Проверяем значения фильтров: модели доверять нельзя. */
function readFilters(args: Record<string, unknown>): Filters {
  const filters: { category?: Category; maxPrice?: number } = {}

  const { category, max_price: maxPrice } = args
  if (category !== undefined && category !== null) {
    if (typeof category !== 'string' || !(category in categories)) {
      return {
        error: `category должна быть одной из: ${Object.keys(categories).join(', ')}`,
      }
    }
    filters.category = category as Category
  }
  if (maxPrice !== undefined && maxPrice !== null) {
    if (typeof maxPrice !== 'number' || !Number.isFinite(maxPrice) || maxPrice < 0) {
      return { error: 'max_price должна быть неотрицательным числом (тенге)' }
    }
    filters.maxPrice = maxPrice
  }
  return filters
}

/** Проверяем часовой пояс: пустой — по умолчанию, выдуманный — ошибка. */
function readTimezone(args: Record<string, unknown>): { timezone: string } | { error: string } {
  const { timezone } = args
  if (timezone === undefined || timezone === null) return { timezone: DEFAULT_TIMEZONE }
  if (typeof timezone === 'string' && timezone.length <= 64) {
    try {
      new Intl.DateTimeFormat('ru-RU', { timeZone: timezone })
      return { timezone }
    } catch {
      // не часовой пояс: сообщим об этом модели ниже
    }
  }
  return { error: 'timezone должна быть названием часового пояса IANA, например Asia/Almaty' }
}

function getTime(timeZone: string) {
  const now = new Date()
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('ru-RU', { timeZone, hourCycle: 'h23', ...options }).format(now)
  return {
    timezone: timeZone,
    time: format({ hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    date: format({ day: 'numeric', month: 'long', year: 'numeric' }),
    weekday: format({ weekday: 'long' }),
    utc: now.toISOString(),
  }
}

function findProducts(filters: { category?: Category; maxPrice?: number }) {
  return products
    .filter(
      (product) =>
        (filters.category === undefined || product.category === filters.category) &&
        (filters.maxPrice === undefined || product.price <= filters.maxPrice),
    )
    .map((product) => ({
      name: product.name,
      description: product.description,
      category: categories[product.category],
      price_tenge: product.price,
    }))
}

/** Выполняет один запрос модели: возвращает ответ для модели и запись для журнала. */
function runToolCall(call: ToolCall): {
  args: Record<string, unknown> | null
  result: unknown
  log: ToolCallLog
  /** Черновик, если это успешный prepare_order */
  draft?: OrderDraft
} {
  const name = typeof call.function?.name === 'string' ? call.function.name : '?'
  const rawArguments = call.function?.arguments
  const args = readArguments(rawArguments)

  if (args === null) {
    const raw =
      typeof rawArguments === 'string' ? rawArguments : JSON.stringify(rawArguments)
    const error = 'Аргументы не читаются как JSON'
    return {
      args: null,
      result: { error: `${error}. Вызови функцию ещё раз с корректным JSON.` },
      log: { name, args: null, rawArgs: String(raw).slice(0, 200), found: 0, error },
    }
  }

  if (name === GET_TIME) {
    const zone = readTimezone(args)
    if ('error' in zone) {
      return { args, result: { error: zone.error }, log: { name, args, error: zone.error } }
    }
    const time = getTime(zone.timezone)
    return {
      args,
      result: time,
      log: { name, args, result: `${time.time}, ${time.date} (${time.timezone})` },
    }
  }

  if (name === PREPARE_ORDER) {
    const prepared = prepareOrder(args)
    if (prepared.error !== undefined) {
      return {
        args,
        result: { error: prepared.error },
        log: { name, args, error: prepared.error },
      }
    }
    const { draft } = prepared
    return {
      args,
      result: prepared.forModel,
      draft,
      log: {
        name,
        args,
        result: `черновик: ${draft.lines.length} поз., итого ${draft.total.toLocaleString('ru-RU')} ₸, заказ не оформлен`,
      },
    }
  }

  if (name !== FIND_PRODUCTS) {
    const error = `Неизвестная функция. Доступны: ${FIND_PRODUCTS}, ${GET_TIME}, ${PREPARE_ORDER}`
    return { args, result: { error }, log: { name, args, error } }
  }

  const filters = readFilters(args)
  if (filters.error !== undefined) {
    return {
      args,
      result: { error: filters.error },
      log: { name, args, found: 0, error: filters.error },
    }
  }

  const found = findProducts(filters)
  return {
    args,
    result: { found: found.length, products: found },
    log: { name, args, found: found.length },
  }
}

interface ModelMessage {
  content?: unknown
  tool_calls?: ToolCall[] | null
}

// Цена или время в тексте ответа: признак того, что модель назвала их, не вызвав функцию
const PRICE_IN_TEXT = /\d\s*(₸|тенге|тг\b)/i
const TIME_IN_TEXT = /\b([01]?\d|2[0-3]):[0-5]\d\b/

// Слова «заказ оформлен/принят»: модель не может оформлять заказ, это делает кнопка на сайте
const ORDER_CLAIM =
  /заказ\S*\s+(?:уже\s+|успешно\s+)?(?:оформлен|принят|размещ[её]н|отправлен|создан|подтвержд[её]н)|(?:оформил[аи]?|принял[аи]?|разместил[аи]?|создал[аи]?)\s+(?:ваш\s+)?заказ|заказ\s*(?:№|#)/i

// «Черновик готов» или отсылка к кнопке без черновика: на экране ничего этого нет
const DRAFT_CLAIM = /черновик\w*\s+(?:заказа\s+)?готов|кнопк\w*\s+[«"]?подтвердить/i

/** Сайт показывает простой текст, а модель иногда всё же ставит markdown */
function cleanAnswer(content: unknown): string {
  return typeof content === 'string'
    ? content.replace(/\*\*|__|`/g, '').replace(/^\s*\*\s+/gm, '— ').trim()
    : ''
}

/**
 * «Размышления» модели занимают почти всё время ответа, поэтому по умолчанию они
 * выключены. Но без них модель иногда пропускает вызов функции и выдумывает товары или время:
 * такие ответы код ловит и перезапрашивает с включёнными «размышлениями».
 */
async function ask(env: Env, messages: Message[], withTools: boolean, thinking: boolean) {
  const output = (await env.AI.run(MODEL, {
    messages,
    ...(withTools ? { tools } : {}),
    temperature: 0.2,
    max_tokens: thinking ? 700 : 400,
    chat_template_kwargs: { enable_thinking: thinking },
  } as never)) as { choices?: { message?: ModelMessage }[] }
  return output.choices?.[0]?.message ?? {}
}

async function consult(env: Env, question: string): Promise<ConsultantResponse> {
  const startedAt = Date.now()
  const messages: Message[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: question },
  ]
  const calls: ToolCallLog[] = []
  // Последний черновик: если prepare_order вызвали снова и он не прошёл, черновика нет
  let draft: OrderDraft | undefined

  for (let round = 0; round < MAX_ROUNDS; round++) {
    // В последнем круге функцию не даём: нужен готовый ответ
    const roundStartedAt = Date.now()
    const withTools = round < MAX_ROUNDS - 1
    let message = await ask(env, messages, withTools, false)
    const hasCalls = Array.isArray(message.tool_calls) && message.tool_calls.length > 0
    if (
      withTools &&
      !hasCalls &&
      calls.length === 0 &&
      typeof message.content === 'string' &&
      (PRICE_IN_TEXT.test(message.content) || TIME_IN_TEXT.test(message.content))
    ) {
      console.log(JSON.stringify({ consultant: 'retry', reason: 'price or time without function' }))
      message = await ask(env, messages, withTools, true)
    }
    console.log(
      JSON.stringify({ consultant: 'model', round, ms: Date.now() - roundStartedAt }),
    )
    const requested = Array.isArray(message.tool_calls)
      ? message.tool_calls.slice(0, MAX_CALLS_PER_ROUND)
      : []

    if (requested.length === 0) {
      let answer = cleanAnswer(message.content)
      // Заказ оформляется только кнопкой на сайте, а кнопка есть только у черновика
      const misleading = (text: string) =>
        ORDER_CLAIM.test(text) || (!draft && DRAFT_CLAIM.test(text))
      if (misleading(answer)) {
        console.log(JSON.stringify({ consultant: 'retry', reason: 'order or draft claimed by model' }))
        answer = cleanAnswer((await ask(env, messages, false, true)).content)
        if (misleading(answer)) {
          answer = draft
            ? 'Черновик заказа готов. Проверьте его ниже и нажмите «Подтвердить», если всё верно.'
            : 'Черновика пока нет. Напишите, какие товары и сколько штук заказать, и я его подготовлю. Заказ оформляется на сайте кнопкой «Подтвердить» под черновиком.'
        }
      }
      console.log(
        JSON.stringify({
          consultant: 'done',
          question: question.slice(0, 200),
          calls: calls.length,
          ms: Date.now() - startedAt,
        }),
      )
      return {
        answer: answer || 'Не получилось ответить. Переформулируйте вопрос.',
        ...(draft ? { draft } : {}),
        calls,
      }
    }

    const echoed: NonNullable<Extract<Message, { role: 'assistant' }>['tool_calls']> = []
    const results: Message[] = []
    requested.forEach((call, index) => {
      const id = typeof call.id === 'string' && call.id ? call.id : `call_${round}_${index}`
      const { args, result, log, draft: prepared } = runToolCall(call)
      calls.push(log)
      if (log.name === PREPARE_ORDER) draft = prepared
      // Что модель попросила и что вернул код: видно в логах Worker
      console.log(JSON.stringify({ consultant: 'call', ...log }))
      echoed.push({
        id,
        type: 'function',
        function: {
          name: log.name,
          // Нечитаемые аргументы модели не возвращаем: вместо них пустой объект
          arguments: JSON.stringify(args ?? {}),
        },
      })
      results.push({ role: 'tool', tool_call_id: id, content: JSON.stringify(result) })
    })

    messages.push(
      {
        role: 'assistant',
        content: typeof message.content === 'string' ? message.content : null,
        tool_calls: echoed,
      },
      ...results,
    )
  }

  return { answer: 'Не получилось ответить. Переформулируйте вопрос.', calls }
}

export async function handleConsultant(request: Request, env: Env) {
  const text = await request.text()
  // 500 символов вопроса с запасом на JSON-экранирование; больше — точно перебор
  if (text.length > 4000) {
    return Response.json(
      { error: `Вопрос длиннее ${MAX_QUESTION_LENGTH} символов` },
      { status: 400 },
    )
  }
  let question: unknown
  try {
    question = Object(JSON.parse(text)).question
  } catch {
    return Response.json({ error: 'Некорректный запрос' }, { status: 400 })
  }

  if (typeof question !== 'string' || question.trim().length === 0) {
    return Response.json({ error: 'Напишите вопрос' }, { status: 400 })
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return Response.json(
      { error: `Вопрос длиннее ${MAX_QUESTION_LENGTH} символов` },
      { status: 400 },
    )
  }

  try {
    return Response.json(await consult(env, question.trim()))
  } catch (caught) {
    console.error('Консультант не смог ответить', caught)
    return Response.json(
      { error: 'Консультант сейчас недоступен. Попробуйте чуть позже.' },
      { status: 502 },
    )
  }
}
