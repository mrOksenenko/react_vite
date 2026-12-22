// Правила Фотостудии. Используются и сайтом, и Worker.

/** Длина промпта по-русски */
export const MAX_PHOTO_PROMPT = 500
/** Английский перевод может быть длиннее оригинала */
export const MAX_PHOTO_PROMPT_EN = 1500
/** Модель принимает входное фото строго меньше 512×512 */
export const PHOTO_SOURCE_SIZE = 480
/** Размер готовой картинки */
export const PHOTO_RESULT_SIZE = 1024
/** Потолок на исходник: PNG 480×480 весит ощутимо меньше */
export const MAX_PHOTO_SOURCE_BYTES = 2 * 1024 * 1024

export interface TranslateResponse {
  english: string
}

export interface PhotoResponse {
  /** Картинка в base64 без префикса data: */
  image: string
  mime: string
}
