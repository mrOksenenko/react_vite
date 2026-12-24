// Правила Фотостудии. Используются и сайтом, и Worker.

/** Длина промпта по-русски */
export const MAX_PHOTO_PROMPT = 500
/** Английский перевод может быть длиннее оригинала */
export const MAX_PHOTO_PROMPT_EN = 1500
/** Сколько раз подряд «Создать с проверкой» рисует картинку */
export const MAX_CHAIN_ATTEMPTS = 3
/** Длина одной строки, которую цепочка дописывает в промпт (по-русски и по-английски) */
export const MAX_APPENDED_LINE = 200
/** Промпт, с которым рисуют: исходный + строки, дописанные цепочкой (по одной на каждую попытку после первой) */
export const MAX_PHOTO_PROMPT_TOTAL =
  MAX_PHOTO_PROMPT + (MAX_CHAIN_ATTEMPTS - 1) * (MAX_APPENDED_LINE + 1)
export const MAX_PHOTO_PROMPT_EN_TOTAL =
  MAX_PHOTO_PROMPT_EN + (MAX_CHAIN_ATTEMPTS - 1) * (MAX_APPENDED_LINE + 1)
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
