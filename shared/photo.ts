// Правила Фотостудии. Используются и сайтом, и Worker.

/** Длина промпта по-русски */
export const MAX_PHOTO_PROMPT = 500
/** Английский перевод может быть длиннее оригинала */
export const MAX_PHOTO_PROMPT_EN = 1500
/** Сколько раз подряд «Создать с проверкой» рисует картинку */
export const MAX_CHAIN_ATTEMPTS = 3
/** Длина одной строки, которую цепочка дописывает в промпт (по-русски и по-английски) */
export const MAX_APPENDED_LINE = 200
/** Турнир: сколько вариантов сверх стартового делает каждая ветка (2–4) */
export const TOURNAMENT_MIN_EXTRA = 2
export const TOURNAMENT_MAX_EXTRA = 4
/** Сколько строк в промпт могут дописать подряд (цепочка или ветка турнира) */
export const MAX_APPENDED_LINES = Math.max(MAX_CHAIN_ATTEMPTS - 1, TOURNAMENT_MAX_EXTRA)
/** Промпт, с которым рисуют: исходный (или поправленный ИИ) + дописанные строки */
export const MAX_PHOTO_PROMPT_TOTAL = MAX_PHOTO_PROMPT + MAX_APPENDED_LINES * (MAX_APPENDED_LINE + 1)
export const MAX_PHOTO_PROMPT_EN_TOTAL =
  MAX_PHOTO_PROMPT_EN + MAX_APPENDED_LINES * (MAX_APPENDED_LINE + 1)
/** В турнире всего вариантов: (старт + доп.) в двух ветках */
export const MAX_VOTE_VARIANTS = 2 * (TOURNAMENT_MAX_EXTRA + 1)
/** Три зрячие модели, которые голосуют за лучший вариант */
export const VOTE_MODELS = [
  { id: '@cf/google/gemma-4-26b-a4b-it', name: 'Gemma 4' },
  { id: '@cf/meta/llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout' },
  { id: '@cf/meta/llama-3.2-11b-vision-instruct', name: 'Llama 3.2 Vision' },
] as const
/** Модель принимает входное фото строго меньше 512×512 */
export const PHOTO_SOURCE_SIZE = 480
/** Размер готовой картинки */
export const PHOTO_RESULT_SIZE = 1024
/** Потолок на исходник: PNG 480×480 весит ощутимо меньше */
export const MAX_PHOTO_SOURCE_BYTES = 2 * 1024 * 1024

export interface TranslateResponse {
  english: string
}

/**
 * Ответ на «что делать с этим «нет»»: либо строка для промпта (по-русски и по-английски),
 * либо отказ: «нет» относится к тому, что пользователь сам просил, это не проблема.
 */
export type RefineResponse =
  | { skip: false; lineRu: string; lineEn: string }
  | { skip: true; why: string }

/** Самая длинная заметка о реальном размере товара */
export const MAX_SIZE_NOTE = 300

/** Реальные пропорции: размер товара известен, или ИИ задаёт владельцу вопрос */
export type ProportionsResponse = { known: true; size: string } | { known: false; question: string }

/** ИИ поправил промпт до генерации (ветка Б турнира) */
export interface ImproveResponse {
  ru: string
  en: string
}

/** ИИ посмотрел на картинку: что не так и какую строку дописать в промпт */
export interface CritiqueResponse {
  /** Картинка нравится: товар тот же, просьба выполнена, пропорции и аккуратность в порядке */
  good: boolean
  problem: string
  lineRu: string
  lineEn: string
}

/** Голос одной модели: номер лучшего варианта и одна фраза почему */
export interface VoteResponse {
  winner: number
  reason: string
}

/** Ответ модели на один вопрос проверки */
export interface PhotoCheckAnswer {
  question: string
  answer: 'yes' | 'no'
  /** Одна фраза: почему так */
  reason: string
}

export interface PhotoCheckResponse {
  answers: PhotoCheckAnswer[]
}

/** Сколько последних версий товара показываем: хватает одной выборки из KV */
export const MAX_SHOWN_VERSIONS = 30

/** Сохранённая версия фото. Сама картинка лежит отдельно: GET /api/photo/image/:id */
export interface PhotoVersion {
  id: string
  productId: string
  /** Номер версии внутри товара */
  number: number
  /** Промпт по-русски, как его написал владелец */
  prompt: string
  /** Перевод, который ушёл в модель */
  english: string
  mime: string
  createdAt: number
}

export const photoImageUrl = (id: string) => `/api/photo/image/${id}`
