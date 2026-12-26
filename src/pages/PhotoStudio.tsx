import {
  ArrowDownIcon,
  ArrowLeftIcon,
  CheckIcon,
  DownloadIcon,
  HeartIcon,
  LockKeyholeIcon,
  LogOutIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  ScanSearchIcon,
  SparklesIcon,
  SquareIcon,
  TriangleAlertIcon,
  Trash2Icon,
  TrophyIcon,
  XIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { products, type Product } from '../../shared/catalog'
import {
  MAX_CHAIN_ATTEMPTS,
  MAX_PHOTO_PROMPT,
  PHOTO_SOURCE_SIZE,
  TOURNAMENT_MAX_EXTRA,
  TOURNAMENT_MIN_EXTRA,
  VOTE_MODELS,
  photoImageUrl,
  type PhotoCheckAnswer,
  type PhotoVersion,
} from '../../shared/photo'
import {
  UnauthorizedError,
  checkPhoto,
  checkProportions,
  critiquePhoto,
  deletePhotoVersion,
  fetchPhotoVersions,
  generatePhoto,
  hasStudioSession,
  improvePrompt,
  refinePrompt,
  studioLogin,
  studioLogout,
  translatePrompt,
  votePhoto,
} from '../api'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { ToyArt } from '../components/ToyArt'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { useTheme } from '../useTheme'

type Status = 'translating' | 'generating' | 'done' | 'error'

/** Ветки турнира: А — промпт как есть, Б — промпт после правки ИИ */
type Branch = 'А' | 'Б'

interface Tournament {
  id: string
  productId: string
  /** Промпт, как его написал владелец магазина */
  original: string
  phase: 'preparing' | 'asking' | 'drawing' | 'voting' | 'done' | 'stopped' | 'failed'
  /** Реальный размер товара и пропорции: по ним правятся промпты и судят картинки */
  size?: string
  /** Вопрос владельцу, если размер определить нельзя (фаза «asking») */
  question?: string
  /** Почему размер не определён (шаг не удался или владелец пропустил вопрос) */
  sizeNote?: string
  /** Промпт после правки ИИ (ветка Б) */
  improved?: { ru: string; en: string }
  /** Голос каждой модели по её id из VOTE_MODELS */
  votes: Record<string, { status: 'voting' | 'done' | 'error'; winner?: number; reason?: string; error?: string }>
  /** Вариант, который понравился владельцу магазина. В счёт моделей не входит */
  liked?: number
  error?: string
}

interface Version {
  id: string
  productId: string
  /** Номер версии внутри товара */
  number: number
  prompt: string
  english?: string
  status: Status
  url?: string
  extension?: string
  error?: string
  /** Номер версии в KV. У только что созданной он отличается от временного `id` браузера */
  storedId?: string
  /** Когда версия сохранена в KV (по этому времени сервер находит её для удаления) */
  createdAt?: number
  /** Проверка моделью: ответы на вопросы из worker/photo-questions.ts */
  check?: {
    status: 'checking' | 'done' | 'error'
    answers?: PhotoCheckAnswer[]
    error?: string
  }
  /** Версия сделана кнопкой «Создать с проверкой» */
  chain?: {
    attempt: number
    /** Идёт шаг «Gemma дописывает строку в промпт» */
    refining?: boolean
    /** Строка, дописанная в промпт после проверки этой версии (по ней рисуется следующая) */
    added?: string
    /** «Нет», которые не считаем проблемой: они про то, что просили в промпте. Дописывать из-за них нечего */
    skipped?: { question: string; why: string }[]
    /** Лучшая из попыток цепочки (меньше всего настоящих «нет»). Ставится, если цепочка кончилась не на «всё хорошо» */
    best?: boolean
    /** Чем кончилась цепочка. Заполнено только у последней версии */
    outcome?: 'passed' | 'exhausted' | 'no-progress' | 'stopped' | 'failed'
    error?: string
  }
  /** Версия сделана «Турниром картинок» */
  tour?: {
    id: string
    branch: Branch
    /** 0 — стартовая картинка ветки, дальше варианты */
    step: number
    /** Номер варианта в турнире: по нему голосуют модели */
    n: number
    /** Идёт шаг «Gemma смотрит на картинку и правит промпт» */
    critiquing?: boolean
    /** Что Gemma заметила на этой картинке */
    problem?: string
    /** Строка, дописанная в промпт по этой картинке (по ней рисуется следующий вариант) */
    added?: string
    /** Ветка остановилась на этой картинке из-за ошибки */
    error?: string
    /** Чем кончилась ветка: Gemma довольна картинкой или дошли до предела вариантов */
    end?: 'satisfied' | 'limit'
  }
}

const branchTitle: Record<Branch, string> = {
  А: 'Ветка А: ваш промпт как есть',
  Б: 'Ветка Б: промпт, который поправил ИИ',
}

/**
 * Сводная картинка для голосования: исходник и все варианты с номерами в кружках, одна картинка.
 * Одна и та же сводка уходит всем трём моделям, поэтому у них одинаковые условия:
 * Llama 3.2 Vision принимает только одну картинку на запрос.
 */
async function buildSheet(source: Blob, variants: { n: number; storedId: string }[]): Promise<Blob> {
  const COLS = 4
  const CELL = 400
  const GAP = 8
  const rows = Math.ceil((variants.length + 1) / COLS)
  const canvas = document.createElement('canvas')
  canvas.width = COLS * CELL + (COLS + 1) * GAP
  canvas.height = rows * CELL + (rows + 1) * GAP
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Не удалось собрать сводную картинку')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const bitmaps = await Promise.all([
    createImageBitmap(source),
    ...variants.map(async (variant) => {
      const response = await fetch(photoImageUrl(variant.storedId))
      if (!response.ok) throw new Error('Не удалось загрузить картинку для голосования')
      return createImageBitmap(await response.blob())
    }),
  ])

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  bitmaps.forEach((bitmap, index) => {
    const x = GAP + (index % COLS) * (CELL + GAP)
    const y = GAP + Math.floor(index / COLS) * (CELL + GAP)
    ctx.drawImage(bitmap, x, y, CELL, CELL)
    bitmap.close()
    if (index === 0) {
      ctx.fillStyle = '#111111'
      ctx.fillRect(x + 8, y + 8, 168, 44)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 26px sans-serif'
      ctx.fillText('ИСХОДНИК', x + 92, y + 31)
    } else {
      ctx.beginPath()
      ctx.arc(x + 42, y + 42, 32, 0, Math.PI * 2)
      ctx.fillStyle = '#111111'
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 34px sans-serif'
      ctx.fillText(String(variants[index - 1].n), x + 42, y + 44)
    }
  })

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Не удалось собрать сводную картинку'))),
      'image/jpeg',
      0.85,
    ),
  )
}

const statusText: Record<'translating' | 'generating', string> = {
  translating: 'Переводим промпт на английский…',
  generating: 'Рисуем новую версию…',
}

/** SVG-рисунок товара → PNG для модели (вход строго меньше 512×512). */
function rasterize(svg: SVGSVGElement): Promise<Blob> {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('width', String(PHOTO_SOURCE_SIZE))
  clone.setAttribute('height', String(PHOTO_SOURCE_SIZE))
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')

  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clone)], {
      type: 'image/svg+xml',
    }),
  )

  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = PHOTO_SOURCE_SIZE
      const context = canvas.getContext('2d')!
      // У рисунка нет фона: ставим ровный светлый, как у предметной съёмки
      context.fillStyle = '#f5f2ea'
      context.fillRect(0, 0, PHOTO_SOURCE_SIZE, PHOTO_SOURCE_SIZE)
      context.drawImage(image, 0, 0, PHOTO_SOURCE_SIZE, PHOTO_SOURCE_SIZE)
      URL.revokeObjectURL(url)
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Не удалось подготовить фото'))),
        'image/png',
      )
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Не удалось подготовить фото'))
    }
    image.src = url
  })
}

const extensionOf = (mime: string) => (mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1])

/** Версия из KV уже готова: картинка отдаётся по ссылке на Worker. */
function fromStored(stored: PhotoVersion): Version {
  return {
    id: stored.id,
    productId: stored.productId,
    number: stored.number,
    prompt: stored.prompt,
    english: stored.english,
    status: 'done',
    url: photoImageUrl(stored.id),
    extension: extensionOf(stored.mime),
    createdAt: stored.createdAt,
  }
}

function Studio({ onLocked }: { onLocked: () => void }) {
  const { theme, chooseTheme } = useTheme()
  const [productId, setProductId] = useState(products[0].id)
  const [prompt, setPrompt] = useState('')
  const [versions, setVersions] = useState<Version[]>([])
  const [busy, setBusy] = useState(false)
  // Для каких товаров версии из KV уже загружены, и у каких загрузка упала
  const [loadedIds, setLoadedIds] = useState<string[]>([])
  const [loadFailed, setLoadFailed] = useState<string | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [prepared, setPrepared] = useState<{ productId: string; blob: Blob; url: string } | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)
  const [chainRunning, setChainRunning] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [deleting, setDeleting] = useState<string[]>([])
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  const [tourRunning, setTourRunning] = useState(false)
  const stopRef = useRef(false)
  /** Ждёт ответа владельца на вопрос о пропорциях: строка — ответ, пустая — пропустить, null — остановить */
  const answerRef = useRef<((answer: string | null) => void) | null>(null)
  const artRef = useRef<HTMLDivElement>(null)
  const urls = useRef<string[]>([])

  const product = products.find((p) => p.id === productId) as Product
  // Исходник другого товара не показываем, пока не готов свой
  const source = prepared?.productId === productId ? prepared : null
  const sourceFailed = failedId === productId
  const loadingVersions = !loadedIds.includes(productId) && loadFailed !== productId
  const shown = versions.filter((version) => version.productId === productId)
  // Версии текущего турнира показываем в его разделе, остальные (и старые турниры) в общем списке
  const tourId = tournament && tournament.productId === productId ? tournament.id : null
  const tourVersions = tourId ? shown.filter((version) => version.tour?.id === tourId) : []
  const listed = tourId ? shown.filter((version) => version.tour?.id !== tourId) : shown

  useEffect(() => {
    document.title = 'Фотостудия — Ёлкино'
    const urlsToRevoke = urls.current
    return () => urlsToRevoke.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  // Сохранённые версии подгружаем при первом выборе товара
  useEffect(() => {
    if (loadedIds.includes(productId)) return
    let cancelled = false
    fetchPhotoVersions(productId).then(
      (stored) => {
        if (cancelled) return
        setVersions((list) => {
          const have = new Set(list.map((version) => version.id))
          return [...list, ...stored.filter((item) => !have.has(item.id)).map(fromStored)]
        })
        setLoadedIds((ids) => [...ids, productId])
        setLoadFailed(null)
      },
      (cause) => {
        if (cancelled) return
        if (cause instanceof UnauthorizedError) onLocked()
        else setLoadFailed(productId)
      },
    )
    return () => {
      cancelled = true
    }
    // loadedIds читаем только как признак «уже загружено»
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, loadAttempt, onLocked])

  // Исходное фото — это рисунок товара, переведённый в PNG
  useEffect(() => {
    let cancelled = false
    const svg = artRef.current?.querySelector('svg')
    if (!svg) return
    rasterize(svg).then(
      (blob) => {
        if (cancelled) return
        const url = URL.createObjectURL(blob)
        urls.current.push(url)
        setPrepared({ productId, blob, url })
      },
      () => !cancelled && setFailedId(productId),
    )
    return () => {
      cancelled = true
    }
  }, [productId])

  function patch(id: string, changes: Partial<Version>) {
    setVersions((list) =>
      list.map((version) => (version.id === id ? { ...version, ...changes } : version)),
    )
  }

  function patchChain(id: string, changes: Partial<NonNullable<Version['chain']>>) {
    setVersions((list) =>
      list.map((version) =>
        version.id === id ? { ...version, chain: { ...version.chain!, ...changes } } : version,
      ),
    )
  }

  /** Переводит промпт (если ещё не переведён), рисует версию и записывает её в карточку. */
  async function generate(version: Version, blob: Blob) {
    let english = version.english
    if (!english) {
      patch(version.id, { status: 'translating', error: undefined })
      english = await translatePrompt(version.prompt, version.productId)
    }
    patch(version.id, { english, status: 'generating', error: undefined })

    const stored = await generatePhoto({
      source: blob,
      productId: version.productId,
      prompt: version.prompt,
      english,
      number: version.number,
    })
    // Сервер уже сохранил версию в KV и назвал её номер
    patch(version.id, {
      status: 'done',
      storedId: stored.id,
      createdAt: stored.createdAt,
      number: stored.number,
      url: photoImageUrl(stored.id),
      extension: extensionOf(stored.mime),
    })
    return { storedId: stored.id, english, number: stored.number }
  }

  async function run(version: Version, blob: Blob) {
    setBusy(true)
    try {
      await generate(version, blob)
    } catch (cause) {
      if (cause instanceof UnauthorizedError) onLocked()
      patch(version.id, {
        status: 'error',
        error: cause instanceof Error ? cause.message : 'Не удалось создать фото',
      })
    } finally {
      setBusy(false)
    }
  }

  async function check(version: Version, blob: Blob) {
    patch(version.id, { check: { status: 'checking' } })
    try {
      const { answers } = await checkPhoto({
        source: blob,
        versionId: version.storedId ?? version.id,
        prompt: version.prompt,
      })
      patch(version.id, { check: { status: 'done', answers } })
    } catch (cause) {
      if (cause instanceof UnauthorizedError) onLocked()
      patch(version.id, {
        check: {
          status: 'error',
          error: cause instanceof Error ? cause.message : 'Не удалось проверить версию',
        },
      })
    }
  }

  /**
   * «Создать с проверкой»: рисуем → Gemma проверяет по вопросам → на каждое «нет» Gemma решает,
   * проблема ли это (если «нет» про то, что просили в промпте, пропускаем), и про первую настоящую
   * проблему дописывает в конец промпта одну строку → рисуем снова.
   * Не больше MAX_CHAIN_ATTEMPTS картинок. Прежние строки промпта не трогаем, только дописываем.
   * Если после дописывания не стало лучше, останавливаемся. Лучшую попытку помечаем.
   */
  async function createChecked() {
    const text = prompt.trim()
    if (!text || !source || busy) return
    const blob = source.blob

    stopRef.current = false
    setStopping(false)
    setBusy(true)
    setChainRunning(true)

    /** Сколько настоящих «нет» было у каждой проверенной попытки */
    const results: { id: string; problems: number }[] = []
    const markBest = () => {
      let best = results[0]
      for (const item of results) if (item.problems < best.problems) best = item
      if (best) patchChain(best.id, { best: true })
    }
    const finish = (id: string, outcome: NonNullable<Version['chain']>['outcome']) => {
      patchChain(id, { outcome })
      // После «всё хорошо» лучшая и так последняя
      if (outcome !== 'passed') markBest()
    }

    let current: Version | null = null
    let step: 'generate' | 'check' | 'refine' = 'generate'
    try {
      let ru = text
      let en: string | undefined
      let number = Math.max(0, ...shown.map((item) => item.number))

      for (let attempt = 1; attempt <= MAX_CHAIN_ATTEMPTS; attempt++) {
        const version: Version = {
          id: crypto.randomUUID(),
          productId,
          number: ++number,
          prompt: ru,
          english: en,
          status: en ? 'generating' : 'translating',
          chain: { attempt },
        }
        current = version
        setVersions((list) => [version, ...list])

        step = 'generate'
        const made = await generate(version, blob)
        en = made.english
        number = Math.max(number, made.number)

        if (stopRef.current) return finish(version.id, 'stopped')

        step = 'check'
        patch(version.id, { check: { status: 'checking' } })
        const { answers } = await checkPhoto({
          source: blob,
          versionId: made.storedId,
          prompt: ru,
        })
        patch(version.id, { check: { status: 'done', answers } })

        const noes = answers.filter((item) => item.answer === 'no')
        if (noes.length === 0) {
          results.push({ id: version.id, problems: 0 })
          return finish(version.id, 'passed')
        }
        if (stopRef.current) {
          results.push({ id: version.id, problems: noes.length })
          return finish(version.id, 'stopped')
        }

        // Идём по «нет» по порядку: пропускаем те, что про просьбу, и берём первую настоящую проблему
        step = 'refine'
        patchChain(version.id, { refining: true })
        const skipped: { question: string; why: string }[] = []
        let line: { lineRu: string; lineEn: string } | null = null
        for (const item of noes) {
          const answer = await refinePrompt({
            originalRu: text,
            productId,
            promptRu: ru,
            english: en,
            question: item.question,
            reason: item.reason,
          })
          if (answer.skip) {
            skipped.push({ question: item.question, why: answer.why })
            patchChain(version.id, { skipped: [...skipped] })
          } else {
            line = answer
            break
          }
        }
        patchChain(version.id, { refining: false })

        // Не разобранные «нет» после первой настоящей проблемы считаем проблемами
        const problems = noes.length - skipped.length
        results.push({ id: version.id, problems })
        if (!line) return finish(version.id, 'passed')

        const bestBefore = Math.min(...results.slice(0, -1).map((item) => item.problems))
        if (attempt > 1 && problems >= bestBefore) return finish(version.id, 'no-progress')
        if (attempt === MAX_CHAIN_ATTEMPTS) return finish(version.id, 'exhausted')
        if (stopRef.current) return finish(version.id, 'stopped')

        ru = `${ru}\n${line.lineRu}`
        en = `${en}\n${line.lineEn}`
        patchChain(version.id, { added: line.lineRu })
      }
    } catch (cause) {
      if (cause instanceof UnauthorizedError) onLocked()
      const message = cause instanceof Error ? cause.message : 'Неизвестная ошибка'
      if (current) {
        if (step === 'generate') {
          patch(current.id, { status: 'error', error: message })
        } else if (step === 'check') {
          patch(current.id, { check: { status: 'error', error: message } })
        }
        patchChain(current.id, { refining: false, error: message })
        finish(current.id, 'failed')
      }
    } finally {
      setBusy(false)
      setChainRunning(false)
      setStopping(false)
    }
  }

  /** «Мне нравится»: один выбор на турнир, повторный клик снимает его. Счёт голосов моделей не меняется. */
  function toggleLike(n: number) {
    setTournament((current) =>
      current ? { ...current, liked: current.liked === n ? undefined : n } : current,
    )
  }

  function patchTour(id: string, changes: Partial<NonNullable<Version['tour']>>) {
    setVersions((list) =>
      list.map((version) =>
        version.id === id ? { ...version, tour: { ...version.tour!, ...changes } } : version,
      ),
    )
  }

  /**
   * «Турнир картинок». Старт сразу с двух картинок: А — по промпту как есть, Б — по промпту, который ИИ
   * поправил до генерации. От каждой Gemma делает ещё 2–4 варианта: смотрит на картинку, называет,
   * что не так, и дописывает в промпт строку (прежние строки не удаляются). Ветка кончается, когда
   * Gemma довольна (но не раньше второго варианта) или на четвёртом. Ветки идут параллельно.
   * Потом три зрячие модели смотрят на сводную картинку всех вариантов и голосуют за лучший.
   */
  async function startTournament() {
    const text = prompt.trim()
    if (!text || !source || busy) return
    const blob = source.blob
    const id = crypto.randomUUID()
    const tourProduct = productId

    stopRef.current = false
    setStopping(false)
    setBusy(true)
    setTourRunning(true)
    setTournament({
      id,
      productId: tourProduct,
      original: text,
      phase: 'preparing',
      votes: {},
    })
    const update = (changes: Partial<Tournament>) =>
      setTournament((current) => (current && current.id === id ? { ...current, ...changes } : current))
    const setVote = (model: string, vote: Tournament['votes'][string]) =>
      setTournament((current) =>
        current && current.id === id ? { ...current, votes: { ...current.votes, [model]: vote } } : current,
      )

    /** Готовые картинки: только они идут на голосование */
    const finished: { n: number; storedId: string }[] = []
    let number = Math.max(0, ...shown.map((item) => item.number))
    /** Сквозной номер варианта: ветки идут параллельно, поэтому номера выдаём по мере появления картинок */
    let nextN = 0

    async function runBranch(label: Branch, startRu: string, startEn: string, size?: string) {
      let ru = startRu
      let en = startEn
      let working: string | null = null
      let stage: 'critique' | 'generate' = 'generate'
      try {
        for (let step = 0; step <= TOURNAMENT_MAX_EXTRA; step++) {
          if (stopRef.current) return

          stage = 'generate'
          const version: Version = {
            id: crypto.randomUUID(),
            productId: tourProduct,
            number: ++number,
            prompt: ru,
            english: en,
            status: 'generating',
            tour: { id, branch: label, step, n: ++nextN },
          }
          working = version.id
          setVersions((list) => [version, ...list])
          const made = await generate(version, blob)
          number = Math.max(number, made.number)
          finished.push({ n: version.tour!.n, storedId: made.storedId })

          // Дальше некуда: разбирать последнюю картинку незачем
          if (step === TOURNAMENT_MAX_EXTRA) {
            patchTour(version.id, { end: 'limit' })
            return
          }
          if (stopRef.current) return

          stage = 'critique'
          patchTour(version.id, { critiquing: true })
          const critique = await critiquePhoto({
            source: blob,
            versionId: made.storedId,
            productId: tourProduct,
            originalRu: text,
            promptRu: ru,
            english: en,
            size,
          })
          // Gemma довольна, и два варианта уже есть: ветка закончена, строку не дописываем
          if (critique.good && step >= TOURNAMENT_MIN_EXTRA) {
            patchTour(version.id, { critiquing: false, problem: critique.problem, end: 'satisfied' })
            return
          }
          ru = `${ru}\n${critique.lineRu}`
          en = `${en}\n${critique.lineEn}`
          patchTour(version.id, { critiquing: false, problem: critique.problem, added: critique.lineRu })
          if (stopRef.current) return
        }
      } catch (cause) {
        if (cause instanceof UnauthorizedError) onLocked()
        const message = cause instanceof Error ? cause.message : 'Неизвестная ошибка'
        if (working) {
          if (stage === 'generate') patch(working, { status: 'error', error: message })
          patchTour(working, { critiquing: false, error: message })
        }
      }
    }

    try {
      // Шаг 0: реальные пропорции. Если размер определить нельзя, спрашиваем владельца (один раз)
      let size: string | undefined
      try {
        const found = await checkProportions({ prompt: text, productId: tourProduct })
        if (found.known) size = found.size
        else {
          update({ phase: 'asking', question: found.question })
          const answer = await new Promise<string | null>((resolve) => {
            answerRef.current = resolve
          })
          answerRef.current = null
          update({ question: undefined, phase: 'preparing' })
          if (answer === null || stopRef.current) return update({ phase: 'stopped' })
          if (answer.trim()) {
            const again = await checkProportions({ prompt: text, productId: tourProduct, answer: answer.trim() })
            if (again.known) size = again.size
          } else {
            update({ sizeNote: 'Вы пропустили вопрос: пропорции остаются на усмотрение моделей.' })
          }
        }
      } catch (cause) {
        if (cause instanceof UnauthorizedError) throw cause
        update({ sizeNote: 'Не удалось определить пропорции, идём без них.' })
      }
      update({ size })
      if (stopRef.current) return update({ phase: 'stopped' })

      // Перевод (ветка А) и правка ИИ (ветка Б) не зависят друг от друга
      const [english, improved] = await Promise.all([
        translatePrompt(text, tourProduct),
        improvePrompt(text, tourProduct, size),
      ])
      update({ improved, phase: 'drawing' })
      if (stopRef.current) return update({ phase: 'stopped' })

      await Promise.all([
        runBranch('А', text, english, size),
        runBranch('Б', improved.ru, improved.en, size),
      ])
      if (stopRef.current) return update({ phase: 'stopped' })
      if (finished.length < 2) {
        return update({ phase: 'failed', error: 'Не набралось двух картинок для голосования.' })
      }

      update({ phase: 'voting' })
      const variants = [...finished].sort((a, b) => a.n - b.n)
      const sheet = await buildSheet(blob, variants)
      await Promise.all(
        VOTE_MODELS.map(async (model) => {
          setVote(model.id, { status: 'voting' })
          try {
            const vote = await votePhoto({
              sheet,
              model: model.id,
              numbers: variants.map((variant) => variant.n),
              request: text,
              size,
            })
            setVote(model.id, { status: 'done', winner: vote.winner, reason: vote.reason })
          } catch (cause) {
            if (cause instanceof UnauthorizedError) onLocked()
            setVote(model.id, {
              status: 'error',
              error: cause instanceof Error ? cause.message : 'Неизвестная ошибка',
            })
          }
        }),
      )
      update({ phase: 'done' })
    } catch (cause) {
      if (cause instanceof UnauthorizedError) onLocked()
      update({
        phase: 'failed',
        error: cause instanceof Error ? cause.message : 'Неизвестная ошибка',
      })
    } finally {
      setBusy(false)
      setTourRunning(false)
      setStopping(false)
    }
  }

  /** Убрать версию: сохранённую удаляем и в KV, неудавшуюся просто убираем со страницы */
  async function removeVersion(version: Version): Promise<boolean> {
    setDeleteError(null)
    if (version.status === 'done' && version.createdAt) {
      setDeleting((ids) => [...ids, version.id])
      try {
        await deletePhotoVersion({
          id: version.storedId ?? version.id,
          productId: version.productId,
          createdAt: version.createdAt,
        })
      } catch (cause) {
        if (cause instanceof UnauthorizedError) {
          onLocked()
          return false
        }
        const message = cause instanceof Error ? cause.message : ''
        // Сервер говорит «нет такой версии»: её уже удалили, со страницы тоже убираем
        if (message !== 'Версия не найдена') {
          setDeleteError(message || 'Не удалось удалить версию')
          return false
        }
      } finally {
        setDeleting((ids) => ids.filter((id) => id !== version.id))
      }
    }
    setVersions((list) => list.filter((item) => item.id !== version.id))
    return true
  }

  async function removeAll() {
    setConfirmAll(false)
    for (const version of listed) {
      if (version.status !== 'done' && version.status !== 'error') continue
      if (!(await removeVersion(version))) return
    }
  }

  function create() {
    const text = prompt.trim()
    if (!text || !source || busy) return

    const version: Version = {
      id: crypto.randomUUID(),
      productId,
      number: Math.max(0, ...shown.map((item) => item.number)) + 1,
      prompt: text,
      status: 'translating',
    }
    setVersions((list) => [version, ...list])
    void run(version, source.blob)
  }

  const canCreate = prompt.trim().length > 0 && source !== null && !busy

  return (
    <>
      <header className="sticky top-0 z-40 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-backdrop-filter:bg-background/60">
        <div className="mx-auto flex h-14 max-w-300 items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="outline" size="icon" asChild>
              <a href="/" aria-label="Вернуться в магазин">
                <ArrowLeftIcon />
              </a>
            </Button>
            <h1 className="truncate font-semibold">Фотостудия</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Выйти из студии"
              onClick={() => void studioLogout().then(onLocked)}
            >
              <LogOutIcon />
            </Button>
            <ThemeSwitch mode={theme} onChange={chooseTheme} />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-300 gap-6 px-3 py-4 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:px-4 md:grid-cols-[22rem_1fr] md:items-start md:gap-8 md:py-6">
        {/* Скрытый рисунок: из него делается PNG для модели */}
        <div ref={artRef} hidden aria-hidden="true">
          <ToyArt shape={product.shape} colors={product.colors} />
        </div>

        <section aria-label="Исходное фото и промпт" className="grid gap-4 md:sticky md:top-20">
          <div className="grid gap-2">
            <Label htmlFor="product">Товар</Label>
            <NativeSelect
              id="product"
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              disabled={busy}
            >
              {products.map((item) => (
                <NativeSelectOption key={item.id} value={item.id}>
                  {item.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>

          <figure className="grid gap-2">
            <div className="grid aspect-square w-full max-w-72 place-items-center overflow-hidden rounded-lg border bg-muted/50 md:max-w-none">
              {source ? (
                <img
                  src={source.url}
                  alt={`Исходное фото: ${product.name}`}
                  className="size-full object-contain"
                />
              ) : sourceFailed ? (
                <p className="p-4 text-center text-sm text-destructive">
                  Не удалось подготовить исходное фото
                </p>
              ) : (
                <Spinner className="size-6 text-muted-foreground" aria-label="Готовим фото" />
              )}
            </div>
            <figcaption className="text-sm text-muted-foreground">
              Исходное фото — {product.name}
            </figcaption>
          </figure>

          <div className="grid gap-2">
            <Label htmlFor="prompt">Что сделать с фото</Label>
            <Textarea
              id="prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              maxLength={MAX_PHOTO_PROMPT}
              rows={4}
              placeholder="Например: поставь игрушку на белый фон и добавь мягкую тень"
              disabled={busy}
            />
          </div>

          <Button
            size="lg"
            className="bg-brand text-brand-foreground hover:bg-brand/90"
            disabled={!canCreate}
            onClick={create}
          >
            {busy && !chainRunning ? <Spinner /> : <SparklesIcon />}
            Создать
          </Button>
          {chainRunning || tourRunning ? (
            <Button
              variant="outline"
              size="lg"
              disabled={stopping}
              onClick={() => {
                stopRef.current = true
                answerRef.current?.(null)
                setStopping(true)
              }}
            >
              {stopping ? <Spinner /> : <SquareIcon />}
              {stopping ? 'Остановим после этого шага…' : 'Остановить после этого шага'}
            </Button>
          ) : (
            <>
              <Button variant="outline" size="lg" disabled={!canCreate} onClick={createChecked}>
                <RefreshCwIcon />
                Создать с проверкой
              </Button>
              <Button variant="outline" size="lg" disabled={!canCreate} onClick={startTournament}>
                <TrophyIcon />
                Турнир картинок
              </Button>
            </>
          )}
          <p className="text-sm text-muted-foreground">
            «Создать с проверкой» рисует, проверяет по вопросам и при ответе «нет» дописывает в промпт
            строку и рисует заново. Не больше {MAX_CHAIN_ATTEMPTS} картинок.
          </p>
          <p className="text-sm text-muted-foreground">
            «Турнир картинок» рисует две ветки (ваш промпт как есть и промпт, который поправил ИИ). В
            каждой старт и от {TOURNAMENT_MIN_EXTRA} до {TOURNAMENT_MAX_EXTRA} вариантов: Gemma
            правит промпт, пока картинка ей не понравится. Потом три модели голосуют за лучшую.
          </p>
        </section>

        {/* Турнир и версии — одна колонка: иначе «Версии» уезжают под левую колонку и налезают на неё */}
        <div className="grid min-w-0 gap-6">
          {tournament && tournament.productId === productId && (
            <TournamentPanel
              tournament={tournament}
              versions={tourVersions}
              product={product}
              sourceUrl={source?.url}
              disabled={busy || !source}
              onCheck={(version) => source && void check(version, source.blob)}
              onLike={toggleLike}
              onAnswer={(answer) => answerRef.current?.(answer)}
            />
          )}

          <section aria-label="Версии" className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Версии: {product.name}</h2>
              {listed.some((version) => version.status === 'done' || version.status === 'error') &&
                (confirmAll ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span>Удалить все версии товара? Вернуть их будет нельзя.</span>
                    <Button variant="destructive" size="sm" onClick={() => void removeAll()}>
                      <Trash2Icon />
                      Да, удалить
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setConfirmAll(false)}>
                      Отмена
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || deleting.length > 0}
                    onClick={() => setConfirmAll(true)}
                  >
                    <Trash2Icon />
                    Удалить все
                  </Button>
                ))}
            </div>

            {deleteError && (
              <Alert variant="destructive">
                <TriangleAlertIcon />
                <AlertDescription>{deleteError}</AlertDescription>
              </Alert>
            )}

            {loadFailed === productId && (
              <Alert variant="destructive">
                <TriangleAlertIcon />
                <AlertDescription className="flex flex-wrap items-center gap-2">
                  Не удалось загрузить сохранённые версии.
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setLoadFailed(null)
                      setLoadAttempt((n) => n + 1)
                    }}
                  >
                    Повторить
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {listed.length === 0 ? (
              tourVersions.length > 0 ? null : loadingVersions ? (
                <div className="grid justify-items-center gap-3 p-6 text-muted-foreground">
                  <Spinner className="size-6" aria-label="Загружаем версии" />
                  <p>Загружаем версии…</p>
                </div>
              ) : (
                <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">
                  Версий пока нет. Напишите промпт и нажмите «Создать».
                </p>
              )
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {listed.map((version) => (
                  <li key={version.id}>
                    <VersionCard
                      version={version}
                      productId={product.id}
                      disabled={busy || !source}
                      onRetry={() => source && void run(version, source.blob)}
                      onCheck={() => source && void check(version, source.blob)}
                      onDelete={() => void removeVersion(version)}
                      deleting={deleting.includes(version.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </>
  )
}

function LoginScreen({ onOpen }: { onOpen: () => void }) {
  const [secret, setSecret] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!secret || pending) return
    setPending(true)
    setError(null)
    try {
      await studioLogin(secret)
      onOpen()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось войти')
      setPending(false)
    }
  }

  return (
    <main className="mx-auto grid min-h-svh max-w-sm content-center gap-6 px-4 py-8 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <div className="grid justify-items-center gap-2 text-center">
        <span className="grid size-10 place-items-center rounded-md bg-primary text-primary-foreground">
          <LockKeyholeIcon className="size-5" />
        </span>
        <h1 className="text-xl font-semibold">Фотостудия</h1>
        <p className="text-sm text-muted-foreground">Введите секрет, чтобы войти</p>
      </div>

      <form onSubmit={submit} className="grid gap-3">
        <div className="grid gap-2">
          <Label htmlFor="secret">Секрет</Label>
          <Input
            id="secret"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'secret-error' : undefined}
          />
          {error && (
            <p id="secret-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <Button type="submit" disabled={!secret || pending}>
          {pending && <Spinner />}
          Войти
        </Button>
      </form>

      <a href="/" className="text-center text-sm text-muted-foreground underline underline-offset-4">
        Вернуться в магазин
      </a>
    </main>
  )
}

export default function PhotoStudio() {
  const [access, setAccess] = useState<'checking' | 'locked' | 'open'>('checking')

  useEffect(() => {
    document.title = 'Фотостудия — Ёлкино'
    hasStudioSession().then(
      (ok) => setAccess(ok ? 'open' : 'locked'),
      () => setAccess('locked'),
    )
  }, [])

  if (access === 'checking') return null
  if (access === 'locked') return <LoginScreen onOpen={() => setAccess('open')} />
  return <Studio onLocked={() => setAccess('locked')} />
}

const phaseText: Record<Tournament['phase'], string> = {
  preparing: 'Определяем реальные пропорции, переводим промпт и просим ИИ его поправить…',
  asking: 'Нужно уточнение: ответьте на вопрос ниже, и турнир продолжится.',
  drawing: 'Рисуем две ветки: после каждой картинки Gemma решает, нравится ли она, и правит промпт…',
  voting: 'Три модели смотрят на сводную картинку и голосуют…',
  done: 'Турнир закончен.',
  stopped: 'Турнир остановлен вручную, голосования не будет.',
  failed: 'Турнир не удался.',
}

function TournamentPanel({
  tournament,
  versions,
  product,
  sourceUrl,
  disabled,
  onCheck,
  onLike,
  onAnswer,
}: {
  tournament: Tournament
  versions: Version[]
  product: Product
  /** Исходное фото: корень графа */
  sourceUrl?: string
  disabled: boolean
  onCheck: (version: Version) => void
  onLike: (n: number) => void
  /** Ответ на вопрос о пропорциях; пустая строка — пропустить вопрос */
  onAnswer: (answer: string) => void
}) {
  const [openN, setOpenN] = useState<number | null>(null)
  const [answer, setAnswer] = useState('')
  const running = ['preparing', 'drawing', 'voting'].includes(tournament.phase)
  const branchOf = (n: number) => versions.find((version) => version.tour?.n === n)?.tour?.branch
  const nameOf = (n: number) => `№ ${n}${branchOf(n) ? ` (ветка ${branchOf(n)})` : ''}`

  // Счёт голосов: сколько моделей назвали каждый вариант
  const counts = new Map<number, number>()
  for (const vote of Object.values(tournament.votes)) {
    if (vote.status === 'done' && vote.winner !== undefined) {
      counts.set(vote.winner, (counts.get(vote.winner) ?? 0) + 1)
    }
  }
  const score = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  const top = score[0]?.[1] ?? 0
  const leaders = score.filter(([, count]) => count === top).map(([n]) => n)
  const decided = tournament.phase === 'done'
  const noVotes = versions
    .map((version) => version.tour!.n)
    .filter((n) => !counts.has(n))
    .sort((a, b) => a - b)
  const voted = Object.values(tournament.votes).filter((vote) => vote.status === 'done').length

  return (
    <section aria-label="Турнир" className="grid gap-4">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold">Турнир: {product.name}</h2>
        <p
          role="status"
          className={`flex items-center gap-2 text-sm ${tournament.phase === 'failed' ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {running && <Spinner aria-hidden="true" />}
          {tournament.phase === 'failed' && tournament.error
            ? `${phaseText.failed} ${tournament.error}`
            : phaseText[tournament.phase]}
        </p>
      </div>

      {tournament.size && (
        <p className="rounded-lg border bg-muted/40 p-3 text-sm">
          <span className="text-muted-foreground">Реальные пропорции: </span>
          {tournament.size}
        </p>
      )}
      {tournament.sizeNote && <p className="text-sm text-muted-foreground">{tournament.sizeNote}</p>}

      {tournament.phase === 'asking' && tournament.question && (
        <form
          aria-label="Вопрос о пропорциях"
          className="grid gap-3 rounded-lg border border-primary/40 bg-primary/5 p-3 sm:p-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (answer.trim()) {
              onAnswer(answer.trim())
              setAnswer('')
            }
          }}
        >
          <Label htmlFor="proportions-answer" className="text-base">
            {tournament.question}
          </Label>
          <Input
            id="proportions-answer"
            value={answer}
            maxLength={200}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="Например: высота 25 см"
            autoComplete="off"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="submit" disabled={!answer.trim()}>
              Продолжить
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onAnswer('')
                setAnswer('')
              }}
            >
              Пропустить вопрос
            </Button>
          </div>
        </form>
      )}

      <p className="-mt-2 text-xs text-muted-foreground">
        Нажмите на картинку: откроются её промпт, проверка и «Скачать». Сердечко — «Мне нравится».
      </p>

      <div aria-label="Граф турнира" className="grid">
        <div className="mx-auto grid w-24 gap-1 text-center text-xs sm:w-28">
          <div className="grid aspect-square place-items-center overflow-hidden rounded-lg border bg-muted/50">
            {sourceUrl ? (
              <img src={sourceUrl} alt={`Исходное фото: ${product.name}`} className="size-full object-contain" />
            ) : (
              <Spinner aria-hidden="true" />
            )}
          </div>
          <span className="text-muted-foreground">Исходник</span>
        </div>

        <div className="mx-auto h-3 w-px bg-border" aria-hidden="true" />
        <div className="grid h-4 grid-cols-2 gap-3" aria-hidden="true">
          <div className="relative">
            <span className="absolute top-0 right-[-0.375rem] left-1/2 h-px bg-border" />
            <span className="absolute top-0 bottom-0 left-1/2 w-px bg-border" />
          </div>
          <div className="relative">
            <span className="absolute top-0 right-1/2 left-[-0.375rem] h-px bg-border" />
            <span className="absolute top-0 right-1/2 bottom-0 w-px bg-border" />
          </div>
        </div>

        <div className="grid grid-cols-2 items-start gap-3">
          {(['А', 'Б'] as const).map((label) => {
            const branch = versions
              .filter((version) => version.tour?.branch === label)
              .sort((a, b) => a.tour!.n - b.tour!.n)
            return (
              <div key={label} aria-label={branchTitle[label]} className="mx-auto grid w-full min-w-0 max-w-56 justify-items-stretch">
                <BranchHead
                  branch={label}
                  text={label === 'А' ? tournament.original : tournament.improved?.ru}
                  fallback={
                    tournament.phase === 'asking'
                      ? 'Сначала нужен ваш ответ.'
                      : tournament.phase === 'preparing'
                        ? 'Правим…'
                        : 'Не получилось поправить.'
                  }
                />
                {branch.map((version, index) => {
                  const n = version.tour!.n
                  const next = branch[index + 1]
                  return (
                    <div key={version.id} className="grid justify-items-stretch">
                      <Edge
                        label={index === 0 ? undefined : branch[index - 1].tour?.added}
                        busy={index > 0 && !!branch[index - 1].tour?.critiquing}
                      />
                      <TourNode
                        version={version}
                        votes={Object.keys(tournament.votes).length > 0 ? (counts.get(n) ?? 0) : undefined}
                        winner={decided && leaders.length === 1 && leaders[0] === n}
                        voters={VOTE_MODELS.filter((model) => {
                          const vote = tournament.votes[model.id]
                          return vote?.status === 'done' && vote.winner === n
                        }).map((model) => model.name)}
                        liked={tournament.liked === n}
                        onOpen={() => setOpenN(n)}
                        onLike={() => onLike(n)}
                      />
                      {!next && (version.tour?.added || version.tour?.critiquing) && (
                        <Edge label={version.tour?.added} busy={!!version.tour?.critiquing} last />
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        {(Object.keys(tournament.votes).length > 0 || ['preparing', 'drawing'].includes(tournament.phase)) && (
          <>
            <div className="grid h-4 grid-cols-2 gap-3" aria-hidden="true">
              <div className="relative">
                <span className="absolute right-[-0.375rem] bottom-0 left-1/2 h-px bg-border" />
                <span className="absolute top-0 bottom-0 left-1/2 w-px bg-border" />
              </div>
              <div className="relative">
                <span className="absolute right-1/2 bottom-0 left-[-0.375rem] h-px bg-border" />
                <span className="absolute top-0 right-1/2 bottom-0 w-px bg-border" />
              </div>
            </div>
            <div className="mx-auto h-3 w-px bg-border" aria-hidden="true" />
            <ArrowDownIcon className="mx-auto -mt-1 mb-1 size-4 text-muted-foreground" aria-hidden="true" />
          </>
        )}
      </div>
      <Sheet open={openN !== null} onOpenChange={(open) => !open && setOpenN(null)}>
        <SheetContent className="w-full! gap-0 overflow-y-auto sm:max-w-md!">
          {(() => {
            const version = versions.find((item) => item.tour?.n === openN)
            if (!version) return null
            const n = version.tour!.n
            return (
              <>
                <SheetHeader className="pr-14">
                  <SheetTitle>Вариант № {n}</SheetTitle>
                  <SheetDescription>{branchTitle[version.tour!.branch]}</SheetDescription>
                </SheetHeader>
                <div className="p-4 pt-0">
                  <VersionCard
                    version={version}
                    productId={product.id}
                    disabled={disabled}
                    onRetry={() => {}}
                    onCheck={() => onCheck(version)}
                    liked={tournament.liked === n}
                    onLike={() => onLike(n)}
                    votes={Object.keys(tournament.votes).length > 0 ? (counts.get(n) ?? 0) : undefined}
                    winner={decided && leaders.length === 1 && leaders[0] === n}
                  />
                </div>
              </>
            )
          })()}
        </SheetContent>
      </Sheet>

      {Object.keys(tournament.votes).length > 0 && (
        <div aria-label="Голосование" className="grid gap-3 rounded-lg border p-3 sm:p-4">
          <h3 className="font-medium">Голосование трёх моделей</h3>
          <ul className="grid gap-2 text-sm">
            {VOTE_MODELS.map((model) => {
              const vote = tournament.votes[model.id]
              return (
                <li key={model.id} className="grid gap-0.5">
                  <p className="font-medium">
                    {model.name}
                    {vote?.status === 'done' && vote.winner !== undefined && (
                      <span className="font-normal"> → {nameOf(vote.winner)}</span>
                    )}
                  </p>
                  {vote?.status === 'voting' && (
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Spinner aria-hidden="true" />
                      Смотрит и выбирает…
                    </p>
                  )}
                  {vote?.status === 'done' && (
                    <p className="text-muted-foreground break-words">{vote.reason}</p>
                  )}
                  {vote?.status === 'error' && (
                    <p className="text-destructive break-words">{vote.error}</p>
                  )}
                </li>
              )
            })}
          </ul>

          <div className="grid gap-1 border-t pt-3 text-sm">
            <p className="font-medium">
              Счёт голосов
              {voted > 0 && ` (проголосовали ${voted} из ${VOTE_MODELS.length})`}
            </p>
            {score.length > 0 ? (
              <ul aria-label="Счёт голосов">
                {score.map(([n, count]) => (
                  <li key={n}>
                    {nameOf(n)}: <span className="font-medium">{count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Голосов пока нет.</p>
            )}
            {score.length > 0 && noVotes.length > 0 && (
              <p className="text-muted-foreground">
                Без голосов: {noVotes.map((n) => `№ ${n}`).join(', ')}
              </p>
            )}
            {decided && leaders.length === 1 && (
              <p className="font-medium">
                Победитель: {nameOf(leaders[0])}, голосов {top} из {voted}.
              </p>
            )}
            {decided && leaders.length > 1 && (
              <p className="font-medium">
                Ничья: {leaders.map(nameOf).join(' и ')}, голосов по {top}.
              </p>
            )}
            {decided && leaders.length === 0 && (
              <p className="font-medium text-destructive">
                Ни одна модель не проголосовала, победителя нет.
              </p>
            )}
          </div>
        </div>
      )}

      {tournament.liked !== undefined && (
        <div aria-label="Ваш выбор" className="grid gap-1 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm sm:p-4">
          <p className="font-medium">Ваш выбор: {nameOf(tournament.liked)}</p>
          {decided && voted > 0 && (
            <p className="text-muted-foreground">
              За него проголосовали моделей: {counts.get(tournament.liked) ?? 0} из {voted}.{' '}
              {leaders.length === 1 && leaders[0] === tournament.liked
                ? 'Ваш выбор совпал с победителем моделей.'
                : leaders.includes(tournament.liked)
                  ? 'Он входит в ничью моделей.'
                  : leaders.length > 0
                    ? `Модели выбрали другое: ${leaders.map(nameOf).join(' и ')}.`
                    : ''}
            </p>
          )}
          {!decided && (
            <p className="text-muted-foreground">
              Голосование моделей ещё не закончено: сравнение появится после него.
            </p>
          )}
        </div>
      )}
    </section>
  )
}

/** Верх ветки графа: чей это промпт */
function BranchHead({ branch, text, fallback }: { branch: Branch; text?: string; fallback: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="grid content-start gap-1 rounded-lg border bg-card p-2.5 text-xs sm:p-3 sm:text-sm">
      <span className="font-medium">{branchTitle[branch]}</span>
      {text ? (
        <>
          <p className={`break-words whitespace-pre-line text-muted-foreground ${open ? '' : 'line-clamp-3'}`}>
            {text}
          </p>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="justify-self-start text-primary underline-offset-2 hover:underline"
          >
            {open ? 'Свернуть' : 'Показать полностью'}
          </button>
        </>
      ) : (
        <p className="text-muted-foreground">{fallback}</p>
      )}
    </div>
  )
}

/** Стрелка между узлами. На ней видно, что дописали в промпт, чтобы получить следующую картинку */
function Edge({ label, busy, last }: { label?: string; busy?: boolean; last?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col items-center">
      <div className="h-3 w-px bg-border" aria-hidden="true" />
      {label ? (
        <p
          title={label}
          className="max-w-full rounded-md border border-dashed bg-muted/40 px-2 py-1 text-center text-xs break-words text-muted-foreground"
        >
          <span className="line-clamp-3">
            <span className="font-medium text-foreground">+ </span>
            {label}
          </span>
        </p>
      ) : busy ? (
        <p
          role="status"
          className="flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1 text-xs text-muted-foreground"
        >
          <Spinner aria-hidden="true" />
          Правит промпт…
        </p>
      ) : null}
      {(label || busy || !last) && <div className="h-3 w-px bg-border" aria-hidden="true" />}
      <ArrowDownIcon className="-mt-1 size-4 text-muted-foreground" aria-hidden="true" />
    </div>
  )
}

/** Узел графа: картинка с номером. Клик открывает подробности, сердечко ставит «Мне нравится» */
function TourNode({
  version,
  votes,
  winner,
  voters,
  liked,
  onOpen,
  onLike,
}: {
  version: Version
  votes?: number
  winner: boolean
  /** Какие модели назвали этот вариант лучшим */
  voters: string[]
  liked: boolean
  onOpen: () => void
  onLike: () => void
}) {
  const tour = version.tour!
  const working = version.status === 'translating' || version.status === 'generating'
  const done = version.status === 'done' && !!version.url
  return (
    <div className="relative min-w-0">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Открыть вариант № ${tour.n}, ветка ${tour.branch}`}
        className={`grid w-full gap-1 rounded-lg border bg-card p-1.5 text-left transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${winner ? 'ring-2 ring-primary' : ''} ${liked ? 'border-primary' : ''}`}
      >
        <div className="relative grid aspect-square place-items-center overflow-hidden rounded-md bg-muted/50">
          {done ? (
            <img src={version.url} alt={`Версия ${version.number}`} className="size-full object-contain" />
          ) : working ? (
            <Spinner className="size-6 text-muted-foreground" aria-label="Рисуем" />
          ) : (
            <TriangleAlertIcon className="size-6 text-destructive" aria-label="Не получилось" />
          )}
          <span className="absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-foreground text-xs font-medium text-background">
            {tour.n}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1 px-0.5 pb-0.5 text-xs">
          <span className="font-medium">{tour.step === 0 ? 'Старт' : `Вариант ${tour.step}`}</span>
          {votes !== undefined && (
            <span className="rounded-full bg-muted px-1.5 py-0.5">Голосов: {votes}</span>
          )}
          {winner && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-1.5 py-0.5 font-medium text-primary-foreground">
              <TrophyIcon className="size-3" aria-hidden="true" />
              Победитель
            </span>
          )}
          {tour.error && <span className="text-destructive">Ветка остановилась</span>}
          {tour.end === 'satisfied' && <span className="text-muted-foreground">Gemma довольна</span>}
          {tour.end === 'limit' && (
            <span className="text-muted-foreground">Предел: {TOURNAMENT_MAX_EXTRA} варианта</span>
          )}
        </div>
        {voters.length > 0 && (
          <p className="px-0.5 pb-0.5 text-xs break-words text-muted-foreground">За: {voters.join(', ')}</p>
        )}
      </button>
      {done && (
        <button
          type="button"
          aria-pressed={liked}
          aria-label={liked ? `Снять «Мне нравится» с варианта № ${tour.n}` : `Мне нравится: вариант № ${tour.n}`}
          onClick={onLike}
          className="absolute top-2.5 right-2.5 grid size-7 place-items-center rounded-full border bg-background/90 hover:bg-background"
        >
          <HeartIcon className={`size-4 ${liked ? 'fill-primary text-primary' : ''}`} />
        </button>
      )}
    </div>
  )
}

function VersionCard({
  version,
  productId,
  disabled,
  onRetry,
  onCheck,
  votes,
  winner,
  liked,
  onLike,
  onDelete,
  deleting,
}: {
  version: Version
  productId: string
  disabled: boolean
  onRetry: () => void
  onCheck: () => void
  /** Убрать версию (только в общем списке; в графе турнира её нет) */
  onDelete?: () => void
  deleting?: boolean
  /** Сколько голосов набрал вариант турнира (когда голосование уже идёт) */
  votes?: number
  winner?: boolean
  /** Владелец отметил вариант «Мне нравится» (только карточки турнира) */
  liked?: boolean
  onLike?: () => void
}) {
  const working = version.status === 'translating' || version.status === 'generating'
  const checking = version.check?.status === 'checking'
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <Card
      className={`h-full gap-0 py-0 shadow-xs dark:ring-foreground/15 ${winner ? 'ring-2! ring-primary!' : ''}`}
    >
      <div className="grid aspect-square place-items-center border-b bg-muted/50">
        {version.status === 'done' && version.url ? (
          <img
            src={version.url}
            alt={`Версия ${version.number}`}
            className="size-full object-contain"
          />
        ) : working ? (
          <div className="grid justify-items-center gap-3 p-4 text-center text-sm text-muted-foreground">
            <Spinner className="size-6" aria-hidden="true" />
            <p role="status">{statusText[version.status as 'translating' | 'generating']}</p>
          </div>
        ) : (
          <Alert variant="destructive" className="m-4 w-auto">
            <TriangleAlertIcon />
            <AlertDescription>{version.error}</AlertDescription>
          </Alert>
        )}
      </div>

      {version.check?.status === 'done' && version.check.answers && (
        <ul aria-label="Результат проверки" className="grid gap-2 border-b p-3 text-sm sm:p-4">
          {version.check.answers.map((item, index) => (
            <li key={index} className="grid grid-cols-[auto_1fr] gap-x-2">
              {item.answer === 'yes' ? (
                <CheckIcon className="mt-0.5 size-4 text-green-700 dark:text-green-400" aria-hidden="true" />
              ) : (
                <XIcon className="mt-0.5 size-4 text-destructive" aria-hidden="true" />
              )}
              <div className="grid gap-0.5">
                <p className="font-medium break-words">
                  {item.question}{' '}
                  <span className={item.answer === 'yes' ? 'text-green-700 dark:text-green-400' : 'text-destructive'}>
                    {item.answer === 'yes' ? 'Да' : 'Нет'}
                  </span>
                </p>
                <p className="text-muted-foreground break-words">{item.reason}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {version.check?.status === 'error' && (
        <Alert variant="destructive" className="m-3 w-auto sm:m-4">
          <TriangleAlertIcon />
          <AlertDescription>{version.check.error}</AlertDescription>
        </Alert>
      )}

      {version.tour?.critiquing && (
        <p
          role="status"
          className="flex items-center gap-2 border-b p-3 text-sm text-muted-foreground sm:p-4"
        >
          <Spinner aria-hidden="true" />
          Gemma смотрит на картинку и правит промпт…
        </p>
      )}
      {version.tour?.problem && (
        <div className="grid gap-0.5 border-b bg-muted/40 p-3 text-sm sm:p-4">
          <span className="text-muted-foreground">Что Gemma заметила на этой картинке</span>
          <p className="font-medium break-words">{version.tour.problem}</p>
          {version.tour.added && (
            <>
              <span className="mt-1 text-muted-foreground">
                Дописано в промпт для следующего варианта
              </span>
              <p className="font-medium break-words">{version.tour.added}</p>
            </>
          )}
        </div>
      )}
      {version.tour?.error && version.status === 'done' && (
        <Alert variant="destructive" className="m-3 w-auto sm:m-4">
          <TriangleAlertIcon />
          <AlertDescription>Ветка остановилась: {version.tour.error}</AlertDescription>
        </Alert>
      )}
      {version.chain?.refining && (
        <p
          role="status"
          className="flex items-center gap-2 border-b p-3 text-sm text-muted-foreground sm:p-4"
        >
          <Spinner aria-hidden="true" />
          Gemma дописывает строку в промпт…
        </p>
      )}
      {!!version.chain?.skipped?.length && (
        <div className="grid gap-1 border-b bg-muted/40 p-3 text-sm sm:p-4">
          <span className="text-muted-foreground">
            Эти «нет» не считаем проблемой: они про то, что просили в промпте
          </span>
          {version.chain.skipped.map((item) => (
            <p key={item.question} className="break-words">
              <span className="font-medium">{item.question}</span> {item.why}
            </p>
          ))}
        </div>
      )}
      {version.chain?.added && (
        <div className="grid gap-0.5 border-b bg-muted/40 p-3 text-sm sm:p-4">
          <span className="text-muted-foreground">Дописано в промпт для следующей попытки</span>
          <p className="font-medium break-words">{version.chain.added}</p>
        </div>
      )}
      {version.chain?.outcome && (
        <p
          role="status"
          className={`border-b p-3 text-sm font-medium sm:p-4 ${version.chain.outcome === 'failed' ? 'text-destructive' : ''}`}
        >
          {version.chain.outcome === 'passed' &&
            (version.chain.skipped?.length
              ? 'Настоящих проблем не осталось («нет» только про то, что просили в промпте): цепочка закончена.'
              : 'Все ответы «да»: цепочка закончена.')}
          {version.chain.outcome === 'no-progress' &&
            'Стало не лучше, чем было: цепочка остановлена, новую строку в промпт не дописываем.'}
          {version.chain.outcome === 'exhausted' &&
            `Использованы все ${MAX_CHAIN_ATTEMPTS} попытки, но остались ответы «нет».`}
          {version.chain.outcome === 'stopped' && 'Цепочка остановлена вручную.'}
          {version.chain.outcome === 'failed' &&
            `Цепочка остановлена из-за ошибки: ${version.chain.error ?? 'неизвестная ошибка'}`}
        </p>
      )}

      <CardContent className="grid gap-2 p-3 sm:p-4">
        <p className="font-medium">
          {version.tour
            ? `№ ${version.tour.n} · ветка ${version.tour.branch} · ${version.tour.step === 0 ? 'старт' : `вариант ${version.tour.step}`}`
            : `Версия ${version.number}`}
          {version.chain && ` · попытка ${version.chain.attempt} из ${MAX_CHAIN_ATTEMPTS}`}
          {votes !== undefined && (
            <span className="ml-2 rounded-full bg-muted px-2 py-0.5 align-middle text-xs font-medium">
              Голосов: {votes}
            </span>
          )}
          {liked && (
            <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 align-middle text-xs font-medium text-primary">
              Ваш выбор
            </span>
          )}
          {winner && (
            <span className="ml-2 rounded-full bg-primary px-2 py-0.5 align-middle text-xs font-medium text-primary-foreground">
              Победитель
            </span>
          )}
          {version.chain?.best && (
            <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 align-middle text-xs font-medium text-primary">
              Лучшая попытка
            </span>
          )}
        </p>
        <div className="grid gap-0.5 text-sm">
          <span className="text-muted-foreground">Промпт</span>
          <p className="break-words whitespace-pre-line">{version.prompt}</p>
        </div>
        {version.english && (
          <div className="grid gap-0.5 text-sm">
            <span className="text-muted-foreground">Перевод на английский</span>
            <p lang="en" className="break-words whitespace-pre-line">
              {version.english}
            </p>
          </div>
        )}

        {version.status === 'done' && version.url && (
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <Button variant="outline" disabled={disabled || checking} onClick={onCheck}>
              {checking ? <Spinner /> : <ScanSearchIcon />}
              {checking ? 'Проверяем…' : 'Проверить'}
            </Button>
            <Button variant="outline" asChild>
              <a href={version.url} download={`${productId}-v${version.number}.${version.extension}`}>
                <DownloadIcon />
                Скачать
              </a>
            </Button>
          </div>
        )}
        {version.status === 'done' && version.url && onLike && (
          <Button variant={liked ? 'default' : 'outline'} aria-pressed={liked} onClick={onLike}>
            <HeartIcon className={liked ? 'fill-current' : ''} />
            {liked ? 'Ваш выбор' : 'Мне нравится'}
          </Button>
        )}
        {version.status === 'error' && !version.tour && (
          <Button variant="outline" className="mt-1" disabled={disabled} onClick={onRetry}>
            <RotateCcwIcon />
            Повторить
          </Button>
        )}
        {onDelete && (version.status === 'done' || version.status === 'error') &&
          (confirmDelete && version.status === 'done' ? (
            <div className="mt-1 grid gap-2 rounded-lg border border-destructive/40 p-2 text-sm">
              <p>Удалить версию? Вернуть её будет нельзя.</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="destructive" disabled={deleting} onClick={onDelete}>
                  {deleting ? <Spinner /> : <Trash2Icon />}
                  Удалить
                </Button>
                <Button variant="outline" disabled={deleting} onClick={() => setConfirmDelete(false)}>
                  Отмена
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="justify-self-start text-muted-foreground"
              disabled={disabled || checking}
              onClick={version.status === 'done' ? () => setConfirmDelete(true) : onDelete}
            >
              <Trash2Icon />
              {version.status === 'done' ? 'Удалить' : 'Убрать'}
            </Button>
          ))}
      </CardContent>
    </Card>
  )
}
