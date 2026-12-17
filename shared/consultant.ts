// Общее для сайта и Worker: ограничения и формат ответа консультанта.

import type { OrderDraft } from './order'

export const MAX_QUESTION_LENGTH = 500

/** Что модель попросила вызвать и что вернул наш код. */
export interface ToolCallLog {
  /** Имя функции, которую запросила модель */
  name: string
  /** Аргументы как их прочитал код; null, если они не читаются как JSON */
  args: Record<string, unknown> | null
  /** Сырой текст аргументов, если их не удалось прочитать (обрезан) */
  rawArgs?: string
  /** Сколько товаров вернул код (для поиска по каталогу) */
  found?: number
  /** Что вернул код, если это не список товаров (например, время) */
  result?: string
  /** Что не так, если вызов не удался */
  error?: string
}

export interface ConsultantResponse {
  answer: string
  /** Черновик заказа, если модель его подготовила. Заказ ещё не оформлен. */
  draft?: OrderDraft
  /** Пустой список — модель не вызывала функцию */
  calls: ToolCallLog[]
}
