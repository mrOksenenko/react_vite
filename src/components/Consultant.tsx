import { SendIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import {
  MAX_QUESTION_LENGTH,
  type ConsultantResponse,
  type ToolCallLog,
} from '../../shared/consultant'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { useMediaQuery } from '@/hooks/use-media-query'
import { askConsultant } from '../api'
import { OrderDraftCard } from './OrderDraftCard'

interface Props {
  open: boolean
  onClose: () => void
  /** Подтверждённый черновик: положить его товары в корзину сайта */
  onAddToCart: (items: { id: string; quantity: number }[]) => void
}

function CallLine({ call }: { call: ToolCallLog }) {
  const args = call.args === null ? call.rawArgs || '—' : JSON.stringify(call.args)
  return (
    <li className="grid gap-1 rounded-md border bg-muted/40 p-2.5 text-xs">
      <div>
        Функция: <code className="font-mono font-medium">{call.name}</code>
      </div>
      <div className="break-words">
        Аргументы: <code className="font-mono">{args}</code>
      </div>
      {call.found !== undefined && (
        <div>
          Товаров вернул код: <strong>{call.found}</strong>
        </div>
      )}
      {call.result && (
        <div>
          Вернул код: <strong>{call.result}</strong>
        </div>
      )}
      {call.error && <div className="text-destructive">Ошибка: {call.error}</div>}
    </li>
  )
}

export function Consultant({ open, onClose, onAddToCart }: Props) {
  // На телефоне шторка выезжает снизу, на широком экране — справа
  const wide = useMediaQuery('(min-width: 640px)')
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState('')
  const [reply, setReply] = useState<ConsultantResponse | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')

  const tooLong = question.length > MAX_QUESTION_LENGTH
  const canSend = question.trim().length > 0 && !tooLong && !waiting

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    if (!canSend) return
    const text = question.trim()
    setWaiting(true)
    setError('')
    setReply(null)
    setAsked(text)
    try {
      setReply(await askConsultant(text))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Что-то пошло не так')
    } finally {
      setWaiting(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side={wide ? 'right' : 'bottom'}
        showCloseButton={false}
        aria-describedby={undefined}
        className="max-h-[92dvh] overflow-y-auto rounded-t-3xl pb-[env(safe-area-inset-bottom)] sm:max-h-none sm:rounded-none"
      >
        <SheetHeader className="flex-row items-center justify-between pb-0">
          <SheetTitle className="text-xl">Консультант</SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon" aria-label="Закрыть консультанта">
              <XIcon />
            </Button>
          </SheetClose>
        </SheetHeader>

        <div className="flex flex-col gap-4 px-4 pb-6">
          <form onSubmit={handleSubmit} className="grid gap-2">
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              placeholder="Например: что подарить до 3000 ₸?"
              aria-label="Вопрос консультанту"
              aria-invalid={tooLong}
              className="max-h-40"
            />
            <div className="flex items-center justify-between gap-2">
              <span
                className={
                  tooLong ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'
                }
              >
                {question.length} / {MAX_QUESTION_LENGTH}
              </span>
              <Button type="submit" disabled={!canSend}>
                {waiting ? <Spinner /> : <SendIcon />}
                Спросить
              </Button>
            </div>
          </form>

          {error && (
            <Alert variant="destructive" role="alert">
              <TriangleAlertIcon />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {waiting && (
            <p className="text-sm text-muted-foreground" role="status">
              Консультант думает…
            </p>
          )}

          {reply && (
            <section className="grid gap-3" aria-live="polite">
              <p className="text-xs text-muted-foreground">Вопрос: {asked}</p>
              <p className="text-base leading-relaxed whitespace-pre-wrap">{reply.answer}</p>

              {reply.draft && <OrderDraftCard draft={reply.draft} onAddToCart={onAddToCart} />}

              <div className="grid gap-2 border-t pt-3">
                <h3 className="text-sm font-medium">Журнал</h3>
                {reply.calls.length === 0 ? (
                  <p className="text-sm text-muted-foreground">без функции</p>
                ) : (
                  <ul className="grid gap-2">
                    {reply.calls.map((call, index) => (
                      <CallLine key={index} call={call} />
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
