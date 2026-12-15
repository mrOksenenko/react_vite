import { categories, products, type Category } from '../shared/catalog'
import {
  MAX_QUESTION_LENGTH,
  type ConsultantResponse,
  type ToolCallLog,
} from '../shared/consultant'

// Бесплатная модель Workers AI. Другую не подставлять: часть моделей платные.
const MODEL = '@cf/google/gemma-4-26b-a4b-it'

// Сколько раз можно обратиться к модели за один вопрос и сколько вызовов принять за раз
const MAX_ROUNDS = 3
const MAX_CALLS_PER_ROUND = 3

const SYSTEM_PROMPT = `Ты — консультант интернет-магазина новогодних игрушек «Ёлкино». Отвечай по-русски, коротко и дружелюбно.
Названия товаров, цены и категории бери ТОЛЬКО из результата функции find_products. Ничего не выдумывай и не вспоминай по памяти.
Цены указывай в тенге (₸). Данных об остатках на складе нет, поэтому не обещай наличие.
Если функция ничего не нашла, так и скажи и предложи изменить запрос (другая категория или бюджет).
На приветствия отвечай без вызова функции.
Пиши простым текстом без markdown: без звёздочек, решёток и обратных кавычек. Список — каждый товар с новой строки через «—».`

const FIND_PRODUCTS = 'find_products'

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

  if (name !== FIND_PRODUCTS) {
    const error = `Неизвестная функция. Доступна только ${FIND_PRODUCTS}`
    return { args, result: { error }, log: { name, args, found: 0, error } }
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

async function ask(env: Env, messages: Message[], withTools: boolean) {
  const output = (await env.AI.run(MODEL, {
    messages,
    ...(withTools ? { tools } : {}),
    temperature: 0.2,
    max_tokens: 700,
  } as never)) as { choices?: { message?: ModelMessage }[] }
  return output.choices?.[0]?.message ?? {}
}

async function consult(env: Env, question: string): Promise<ConsultantResponse> {
  const messages: Message[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: question },
  ]
  const calls: ToolCallLog[] = []

  for (let round = 0; round < MAX_ROUNDS; round++) {
    // В последнем круге функцию не даём: нужен готовый ответ
    const message = await ask(env, messages, round < MAX_ROUNDS - 1)
    const requested = Array.isArray(message.tool_calls)
      ? message.tool_calls.slice(0, MAX_CALLS_PER_ROUND)
      : []

    if (requested.length === 0) {
      // Сайт показывает простой текст, а модель иногда всё же ставит markdown
      const answer =
        typeof message.content === 'string'
          ? message.content.replace(/\*\*|__|`/g, '').replace(/^\s*\*\s+/gm, '— ').trim()
          : ''
      return {
        answer: answer || 'Не получилось ответить. Переформулируйте вопрос.',
        calls,
      }
    }

    const echoed: NonNullable<Extract<Message, { role: 'assistant' }>['tool_calls']> = []
    const results: Message[] = []
    requested.forEach((call, index) => {
      const id = typeof call.id === 'string' && call.id ? call.id : `call_${round}_${index}`
      const { args, result, log } = runToolCall(call)
      calls.push(log)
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
