import type { FormEvent, ReactNode } from 'react'
import type { Store } from '../store'
import { useEffect, useState } from 'react'
import { useConfirm } from '../components/Confirm'
import { Sheet } from '../components/Sheet'
import * as sync from '../sync/engine'
import { Actions, Button, Card, cardPad, cn, ErrorText, Field, inputCls, LinkButton, Muted, Switch } from '../ui'

const MIN_PASSWORD = 8

/** «1 операция», «3 операции», «5 операций» */
function ops(n: number): string {
  const m10 = n % 10
  const m100 = n % 100
  const word = m10 === 1 && m100 !== 11 ? 'операция' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'операции' : 'операций'
  return `${n} ${word}`
}

function when(at: number): string {
  const d = new Date(at)
  const today = new Date().toDateString() === d.toDateString()
  const time = d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
  return today ? `сегодня в ${time}` : `${d.toLocaleDateString('ru', { day: 'numeric', month: 'long' })} в ${time}`
}

function Block({ title, children, className }: { title?: string, children: ReactNode, className?: string }) {
  return (
    <Card className={cn(cardPad, 'flex flex-col gap-3', className)}>
      {title && <h2 className="text-base font-semibold">{title}</h2>}
      {children}
    </Card>
  )
}

function Account({ email }: { email: string }) {
  return (
    <Block>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-sm text-muted">{email || 'Аккаунт Google'}</span>
        <LinkButton onClick={() => void sync.signOut()}>Выйти</LinkButton>
      </div>
    </Block>
  )
}

/** Пароль шифрования дважды — опечатка здесь стоила бы данных. */
function NewPassword({ submit, action, busy }: { submit: (p: string) => void, action: string, busy: boolean }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [error, setError] = useState('')
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (a.length < MIN_PASSWORD)
          return setError(`Не короче ${MIN_PASSWORD} знаков`)
        if (a !== b)
          return setError('Пароли не совпадают')
        setError('')
        submit(a)
      }}
    >
      <Field label="Пароль шифрования">
        <input className={inputCls} type="password" name="sync-password" autoComplete="new-password" value={a} onChange={e => setA(e.target.value)} />
      </Field>
      <Field label="Ещё раз">
        <input className={inputCls} type="password" name="sync-password-repeat" autoComplete="new-password" value={b} onChange={e => setB(e.target.value)} />
      </Field>
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" variant="primary" disabled={busy}>{action}</Button>
    </form>
  )
}

function SignIn({ busy }: { busy: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [create, setCreate] = useState(false)
  const [sent, setSent] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void sync.signInEmail(email, password, create)
  }
  return (
    <>
      <Block title="Как это работает">
        <Muted>
          Войдите — данные сохранятся в облаке и появятся на любом устройстве, где вы войдёте в тот же аккаунт.
          Другие пользователи их не видят. Чтобы их не мог прочитать вообще никто, кроме вас, можно включить шифрование паролем.
        </Muted>
      </Block>
      <Block title="Вход">
        <Button variant="primary" disabled={busy} onClick={() => void sync.signInGoogle()}>Войти через Google</Button>
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" />
          или по почте
          <span className="h-px flex-1 bg-line" />
        </div>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Field label="Почта">
            <input className={inputCls} type="email" name="email" autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} required />
          </Field>
          <Field label="Пароль от аккаунта">
            <input className={inputCls} type="password" name="password" autoComplete={create ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required />
          </Field>
          <Button type="submit" disabled={busy}>{create ? 'Создать аккаунт' : 'Войти'}</Button>
        </form>
        <div className="flex flex-wrap justify-between gap-3">
          <LinkButton onClick={() => setCreate(!create)}>{create ? 'Уже есть аккаунт' : 'Создать аккаунт'}</LinkButton>
          {!create && (
            <LinkButton
              disabled={!email || busy}
              onClick={async () => {
                if (await sync.resetAccountPassword(email))
                  setSent(true)
              }}
            >
              Забыли пароль?
            </LinkButton>
          )}
        </div>
        {sent && <p role="status" className="text-sm">Письмо для сброса пароля отправлено.</p>}
      </Block>
    </>
  )
}

function Unlock({ busy, store }: { busy: boolean, store: Store }) {
  const [secret, setSecret] = useState('')
  const [byCode, setByCode] = useState(false)
  const [ask, confirmEl] = useConfirm()
  return (
    <Block title="Введите пароль шифрования">
      <Muted>Данные в облаке зашифрованы. Введите пароль шифрования, который вы придумали.</Muted>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (secret.trim())
            void sync.unlock(secret, byCode)
        }}
      >
        <Field label={byCode ? 'Код восстановления' : 'Пароль шифрования'}>
          {byCode
            ? <input className={cn(inputCls, 'font-mono uppercase')} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-…" value={secret} onChange={e => setSecret(e.target.value)} />
            : <input className={inputCls} type="password" name="sync-password" autoComplete="current-password" value={secret} onChange={e => setSecret(e.target.value)} />}
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Проверяем…' : 'Подключить'}</Button>
      </form>
      <div className="flex flex-wrap justify-between gap-3">
        <LinkButton
          onClick={() => {
            setByCode(!byCode)
            setSecret('')
          }}
        >
          {byCode ? 'Ввести пароль' : 'Забыли пароль? Ввести код'}
        </LinkButton>
        <LinkButton
          className="text-expense"
          onClick={async () => {
            if (await ask({ title: 'Удалить данные в облаке?', text: `Без пароля и кода их не открыть. Облако очистится, синхронизацию можно будет включить заново с данными этого устройства (${ops(store.data.txs.length)}). На других устройствах всё останется как есть.`, action: 'Удалить' }))
              void sync.deleteCloud()
          }}
        >
          Не помню ни того, ни другого
        </LinkButton>
      </div>
      {confirmEl}
    </Block>
  )
}

function RecoveryCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Block title="Код восстановления" className="animate-enter border-fg">
      <Muted>Запишите или сохраните его. Если забудете пароль шифрования, открыть данные можно будет только этим кодом. Больше мы его не покажем.</Muted>
      <p className="rounded-md bg-surface-2 p-3 text-center font-mono text-lg tracking-wider break-all select-all">{code}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code)
              setCopied(true)
            }
            catch {}
          }}
        >
          {copied ? 'Скопировано' : 'Скопировать'}
        </Button>
        <Button variant="primary" onClick={sync.ackRecoveryCode}>Я сохранил</Button>
      </div>
    </Block>
  )
}

function Ready({ s }: { s: sync.SyncState }) {
  const [changing, setChanging] = useState(false)
  const [encrypting, setEncrypting] = useState(false)
  const [ask, confirmEl] = useConfirm()
  return (
    <>
      {s.recoveryCode && <RecoveryCode code={s.recoveryCode} />}
      {s.needPassword && (
        <Block title="Задайте новый пароль шифрования" className="animate-enter">
          <Muted>Вы вошли по коду восстановления. Новый пароль понадобится на других устройствах.</Muted>
          <NewPassword action="Сохранить пароль" busy={s.busy} submit={p => void sync.changePassword(p)} />
        </Block>
      )}
      <Block>
        <div className="flex items-center gap-3">
          <span className={cn('size-2.5 shrink-0 rounded-full', s.error ? 'bg-expense' : 'bg-income', s.busy && 'animate-pulse')} aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{s.busy ? 'Синхронизация…' : s.error ? 'Не удалось синхронизировать' : 'Синхронизация включена'}</span>
            <span className="truncate text-sm text-muted">{s.lastAt ? `Последний раз ${when(s.lastAt)}` : s.email}</span>
          </div>
        </div>
        <Button disabled={s.busy} onClick={() => void sync.syncNow()}>Синхронизировать сейчас</Button>
        <Muted>Изменения отправляются сами через пару секунд, а при открытии приложения подтягиваются с других устройств.</Muted>
      </Block>
      <Block>
        <Switch
          checked={s.encrypted}
          hint={s.encrypted ? 'Данные в облаке может прочитать только тот, кто знает пароль' : 'Сейчас данные защищены входом в аккаунт'}
          onChange={async (on) => {
            if (on)
              setEncrypting(true)
            else if (await ask({ title: 'Выключить шифрование?', text: 'Данные в облаке снова будут защищены только входом в аккаунт. Пароль и код восстановления перестанут быть нужны.', action: 'Выключить' }))
              void sync.disableEncryption()
          }}
        >
          Сквозное шифрование
        </Switch>
        {s.encrypted && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button onClick={() => setChanging(true)}>Сменить пароль</Button>
            <Button
              onClick={async () => {
                if (await ask({ title: 'Новый код восстановления?', text: 'Старый код перестанет работать.', action: 'Создать' }))
                  void sync.renewRecoveryCode()
              }}
            >
              Новый код восстановления
            </Button>
          </div>
        )}
      </Block>
      <Block>
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate text-sm text-muted">{s.email || 'Аккаунт Google'}</span>
          <LinkButton onClick={() => void sync.signOut()}>Выйти</LinkButton>
        </div>
        <Muted>После выхода данные остаются на устройстве, но перестают синхронизироваться.</Muted>
        <Button
          variant="danger"
          onClick={async () => {
            if (await ask({ title: 'Удалить данные из облака?', text: 'Синхронизация выключится на всех устройствах. Данные на самих устройствах останутся.', action: 'Удалить' }))
              void sync.deleteCloud()
          }}
        >
          Удалить данные из облака
        </Button>
      </Block>
      {encrypting && (
        <Sheet title="Сквозное шифрование" onClose={() => setEncrypting(false)}>
          <div className="flex flex-col gap-4">
            <Muted>
              Данные будут шифроваться на устройстве перед отправкой — прочитать их не сможет никто, кроме вас, даже разработчик.
              Пароль понадобится один раз на каждом новом устройстве. Восстановить его нельзя, но мы дадим код восстановления.
            </Muted>
            <NewPassword
              action={s.busy ? 'Шифруем…' : 'Включить шифрование'}
              busy={s.busy}
              submit={async (p) => {
                if (await sync.enableEncryption(p))
                  setEncrypting(false)
              }}
            />
            {s.error && <ErrorText>{s.error}</ErrorText>}
          </div>
        </Sheet>
      )}
      {changing && (
        <Sheet title="Пароль шифрования" onClose={() => setChanging(false)}>
          <div className="flex flex-col gap-4">
            <Muted>Меняется только пароль, которым открывается ключ. На уже подключённых устройствах вводить его заново не нужно.</Muted>
            <NewPassword
              action="Сменить пароль"
              busy={s.busy}
              submit={async (p) => {
                if (await sync.changePassword(p))
                  setChanging(false)
              }}
            />
          </div>
        </Sheet>
      )}
      {confirmEl}
    </>
  )
}

export function SyncPage({ store }: { store: Store }) {
  const s = sync.useSync()
  const [ask, confirmEl] = useConfirm()
  useEffect(sync.prepare, [])

  let body: ReactNode
  if (s.phase === 'off') {
    body = (
      <Block>
        <Muted>Синхронизация пока не подключена. Чтобы не потерять данные, сохраняйте копию в файл в разделе «Резервная копия».</Muted>
      </Block>
    )
  }
  else if (s.phase === 'loading') {
    body = <div className="h-40 animate-pulse rounded-lg bg-surface-2" aria-label="Загрузка" />
  }
  else if (s.phase === 'signed-out') {
    body = <SignIn busy={s.busy} />
  }
  else if (s.phase === 'locked' && !s.cloud) {
    body = (
      <>
        <Block title="В облаке нет данных">
          <Muted>{`Включите синхронизацию — в облако уйдут данные с этого устройства (${ops(store.data.txs.length)}).`}</Muted>
          <Button variant="primary" disabled={s.busy} onClick={() => void sync.enableSync()}>{s.busy ? 'Включаем…' : 'Включить синхронизацию'}</Button>
        </Block>
        <Account email={s.email} />
      </>
    )
  }
  else if (s.phase === 'locked') {
    body = (
      <>
        <Unlock busy={s.busy} store={store} />
        <Account email={s.email} />
      </>
    )
  }
  else if (s.phase === 'choose') {
    body = (
      <Block title="На этом устройстве уже есть данные">
        <Muted>
          {`Здесь ${ops(store.data.txs.length)}. Объединить — операции с обеих сторон сложатся, счета и категории с одинаковыми названиями станут одним. Взять из облака — то, что сейчас на устройстве, заменится.`}
        </Muted>
        <Actions>
          <Button
            disabled={s.busy}
            onClick={async () => {
              if (await ask({ title: 'Заменить данные на устройстве?', text: 'Всё, что сейчас здесь, заменится данными из облака.', action: 'Заменить' }))
                void sync.join('cloud')
            }}
          >
            Взять из облака
          </Button>
          <Button variant="primary" disabled={s.busy} onClick={() => void sync.join('merge')}>Объединить</Button>
        </Actions>
      </Block>
    )
  }
  else {
    body = <Ready s={s} />
  }

  return (
    <>
      {body}
      {s.error && <ErrorText>{s.error}</ErrorText>}
      {confirmEl}
    </>
  )
}
