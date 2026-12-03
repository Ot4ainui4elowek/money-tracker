import type { ReactNode } from 'react'
import { useCallback, useState } from 'react'
import { Actions, Button, Muted } from '../ui'
import { Sheet } from './Sheet'

interface Ask { title: string, text?: ReactNode, action: string }

/**
 * Подтверждение внутри приложения вместо системного confirm(): тот же вид, что у остальных окон,
 * и работает в приложении с ярлыка, где системные окна ведут себя по-разному.
 * Элемент нужно отрисовать рядом (внутри открытого окна — тогда подтверждение появится поверх него).
 */
export function useConfirm(): [(a: Ask) => Promise<boolean>, ReactNode] {
  const [state, setState] = useState<(Ask & { resolve: (ok: boolean) => void }) | null>(null)
  const ask = useCallback((a: Ask) => new Promise<boolean>(resolve => setState({ ...a, resolve })), [])
  const answer = (ok: boolean) => {
    state?.resolve(ok)
    setState(null)
  }
  const el = state && (
    <Sheet title={state.title} onClose={() => answer(false)}>
      <div className="flex flex-col gap-5">
        {state.text && <Muted>{state.text}</Muted>}
        <Actions>
          <Button onClick={() => answer(false)}>Отмена</Button>
          <Button variant="danger" autoFocus onClick={() => answer(true)}>{state.action}</Button>
        </Actions>
      </div>
    </Sheet>
  )
  return [ask, el]
}
