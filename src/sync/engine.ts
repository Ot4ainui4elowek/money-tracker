/**
 * Синхронизация между устройствами через Firebase (вход — Google или почта, хранение — один документ Firestore).
 * По умолчанию снимок данных лежит в облаке как есть: его защищают вход и правила Firestore (каждый видит только себя).
 * По желанию — сквозное шифрование паролем (crypto.ts): тогда прочитать данные не может никто, кроме владельца. Изменения с разных устройств
 * сливаются по записям (merge.ts): общая база — последнее синхронизированное состояние, хранится локально.
 * Firebase загружается только когда синхронизация включена или пользователь начал вход.
 */
import type { Auth, User } from 'firebase/auth'
import type { DocumentReference, Firestore } from 'firebase/firestore/lite'
import type { Data } from '../store'
import { useSyncExternalStore } from 'react'
import { kvGet, kvSet } from '../db'
import { parseData } from '../store'
import { firebaseConfig } from './config'
import { decryptJSON, encryptJSON, newDataKey, newRecoveryCode, packPlain, unpackPlain, unwrapWithCode, unwrapWithPassword, wrapWithCode, wrapWithPassword } from './crypto'
import { mergeInto, restoreLost, same } from './merge'

export type Phase = 'off' | 'loading' | 'signed-out' | 'locked' | 'choose' | 'ready'

export interface SyncState {
  /** off — не настроено; locked — облако зашифровано (или пусто), а ключа на устройстве нет; choose — ждём решения, как объединить */
  phase: Phase
  /** Включено сквозное шифрование */
  encrypted: boolean
  email: string
  /** Есть ли данные в облаке (для locked: ввести пароль или включить заново) */
  cloud: boolean
  busy: boolean
  lastAt: number | null
  error: string
  /** Новый код восстановления — показываем один раз */
  recoveryCode: string | null
  /** Вошли по коду восстановления — нужно задать новый пароль */
  needPassword: boolean
}

/** Доступ к данным приложения. */
export interface Host {
  get: () => Data | null
  apply: (fn: (d: Data) => Data) => void
}

const K = { uid: 'sync:uid', mode: 'sync:mode', key: 'sync:key', base: 'sync:base', rev: 'sync:rev', at: 'sync:at' }
const MAX_BYTES = 950_000 // предел документа Firestore — 1 МиБ

let state: SyncState = {
  phase: firebaseConfig ? 'signed-out' : 'off',
  encrypted: false,
  email: '',
  cloud: false,
  busy: false,
  lastAt: null,
  error: '',
  recoveryCode: null,
  needPassword: false,
}
const listeners = new Set<() => void>()
function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  listeners.forEach(l => l())
}

export function useSync(): SyncState {
  return useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, () => state)
}

// ——— Firebase, по требованию ———

interface FB {
  auth: Auth
  db: Firestore
  a: typeof import('firebase/auth')
  fs: typeof import('firebase/firestore/lite')
}
let fbPromise: Promise<FB> | null = null

function firebase(): Promise<FB> {
  fbPromise ??= (async () => {
    const [{ initializeApp }, a, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')])
    const app = initializeApp(firebaseConfig!)
    const auth = a.initializeAuth(app, {
      persistence: [a.indexedDBLocalPersistence, a.browserLocalPersistence],
      popupRedirectResolver: a.browserPopupRedirectResolver,
    })
    auth.languageCode = 'ru'
    const fb: FB = { auth, db: fs.getFirestore(app), a, fs }
    a.onAuthStateChanged(auth, user => void onUser(user))
    return fb
  })()
  fbPromise.catch(() => {
    fbPromise = null
  })
  return fbPromise
}

// ——— Состояние на устройстве ———

type Mode = 'plain' | 'e2e'
let host: Host | null = null
let user: User | null = null
let key: CryptoKey | null = null
let base: Data | null = null
let rev = 0
/** Облако, пока пользователь выбирает: объединить или заменить */
let pending: { remote: Data, rev: number, key: CryptoKey | null } | null = null

type BytesLike = { toUint8Array: () => Uint8Array }
interface CloudDoc {
  v: number
  rev: number
  enc?: boolean
  data: BytesLike
  iter?: number
  salt?: BytesLike
  wrapPw?: BytesLike
  wrapRc?: BytesLike
}

// первые зашифрованные документы были без поля enc
const isEnc = (d: CloudDoc) => d.enc ?? !!d.wrapPw

async function ref(): Promise<DocumentReference> {
  const { fs, db } = await firebase()
  return fs.doc(db, 'users', user!.uid)
}

async function readCloud(): Promise<CloudDoc | null> {
  const { fs } = await firebase()
  const snap = await fs.getDoc(await ref())
  return snap.exists() ? snap.data() as CloudDoc : null
}

async function decode(d: CloudDoc, k: CryptoKey | null): Promise<Data> {
  return (await decodeFull(d, k)).data
}

/** outdated — снимок записан прежней версией приложения, без планов и подкатегорий. */
async function decodeFull(d: CloudDoc, k: CryptoKey | null): Promise<{ data: Data, outdated: boolean }> {
  const blob = d.data.toUint8Array()
  const raw = isEnc(d) ? await decryptJSON(k!, blob) : await unpackPlain(blob)
  const data = parseData(raw)
  const outdated = !(raw as Partial<Data>).budgets
  return { data: outdated ? restoreLost(data, base) : data, outdated }
}

async function encode(data: Data, k: CryptoKey | null): Promise<Uint8Array> {
  const blob = k ? await encryptJSON(k, data) : await packPlain(data)
  if (blob.length > MAX_BYTES)
    throw new Error('Данных слишком много для синхронизации')
  return blob
}

/** Облако зашифровали на другом устройстве: ключа нет, но общая база остаётся — после пароля сольёмся без вопросов. */
async function lock(error: string) {
  key = null
  await Promise.all([kvSet(K.mode, undefined), kvSet(K.key, undefined)])
  set({ phase: 'locked', cloud: true, encrypted: false, error })
}

async function forget() {
  key = null
  base = null
  rev = 0
  pending = null
  await Promise.all([K.mode, K.key, K.base, K.rev, K.at].map(k => kvSet(k, undefined)))
}

/** Устройство подключено: обычный режим (k = null) или со своим ключом. */
async function connect(k: CryptoKey | null) {
  key = k
  await Promise.all([kvSet(K.mode, k ? 'e2e' : 'plain'), kvSet(K.key, k ?? undefined)])
  set({ encrypted: !!k })
}

async function remember(data: Data, r: number) {
  base = data
  rev = r
  const at = Date.now()
  await Promise.all([kvSet(K.base, data), kvSet(K.rev, r), kvSet(K.at, at)])
  set({ lastAt: at })
}

async function onUser(u: User | null) {
  user = u
  if (!u) {
    set({ phase: 'signed-out', email: '', busy: false })
    return
  }
  set({ email: u.email ?? '', phase: 'loading', error: '' })
  try {
    if (await kvGet<string>(K.uid) !== u.uid) {
      await forget()
      await kvSet(K.uid, u.uid)
    }
    const [m, k, b, r, at] = await Promise.all([kvGet<Mode>(K.mode), kvGet<CryptoKey>(K.key), kvGet<Data>(K.base), kvGet<number>(K.rev), kvGet<number>(K.at)])
    set({ lastAt: at ?? null })
    base = b ? parseData(b) : null
    rev = r ?? 0
    if (m || k) {
      key = k ?? null
      set({ phase: 'ready', encrypted: !!key })
      void syncNow()
      return
    }
    await attachCloud()
  }
  catch (e) {
    set({ phase: 'locked', error: message(e) })
  }
}

/** Устройство ещё не подключено: облака нет — создаём, обычное — подключаемся, зашифрованное — просим пароль. */
async function attachCloud(): Promise<void> {
  const doc = await readCloud()
  if (!doc)
    return startPlain()
  if (isEnc(doc)) {
    set({ phase: 'locked', cloud: true })
    return
  }
  await joinRemote(await decode(doc, null), doc.rev, null)
}

async function startPlain(): Promise<void> {
  const data = host?.get()
  if (!data)
    throw new Error('Данные ещё не загрузились — попробуйте ещё раз')
  const { fs, db } = await firebase()
  const r = await ref()
  const blob = await encode(data, null)
  const created = await fs.runTransaction(db, async (tr) => {
    if ((await tr.get(r)).exists())
      return false
    tr.set(r, { v: 1, enc: false, rev: 1, data: fs.Bytes.fromUint8Array(blob), updatedAt: fs.serverTimestamp() })
    return true
  })
  if (!created)
    return attachCloud()
  await connect(null)
  await remember(data, 1)
  set({ phase: 'ready', cloud: true })
}

async function joinRemote(remote: Data, r: number, k: CryptoKey | null) {
  const local = host?.get()
  // на устройстве ничего не записано — просто берём облако
  if (!local || local.txs.length === 0)
    return take(remote, r, k, false)
  // устройство уже синхронизировалось раньше — сливаем по общей базе, не спрашивая
  if (base)
    return take(remote, r, k, true)
  pending = { remote, rev: r, key: k }
  set({ phase: 'choose' })
}

async function take(remote: Data, r: number, k: CryptoKey | null, mergeLocal: boolean) {
  await connect(k)
  const common = base
  host?.apply(cur => (mergeLocal ? mergeInto(common, cur, remote) : remote))
  await remember(remote, r)
  set({ phase: 'ready' })
  // после объединения на устройстве есть то, чего нет в облаке — отправляем
  if (mergeLocal)
    void syncNow()
}

// ——— Ошибки понятными словами ———

export function message(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const known: Record<string, string> = {
    'auth/invalid-credential': 'Неверная почта или пароль',
    'auth/wrong-password': 'Неверная почта или пароль',
    'auth/user-not-found': 'Такого аккаунта нет — создайте его',
    'auth/email-already-in-use': 'Аккаунт с этой почтой уже есть — войдите',
    'auth/invalid-email': 'Проверьте адрес почты',
    'auth/weak-password': 'Пароль от аккаунта — не короче 6 знаков',
    'auth/missing-password': 'Введите пароль',
    'auth/too-many-requests': 'Слишком много попыток, попробуйте позже',
    'auth/network-request-failed': 'Нет связи с сервером',
    'auth/popup-blocked': 'Браузер заблокировал окно входа — разрешите всплывающие окна или войдите по почте',
    'auth/popup-closed-by-user': 'Окно входа закрыто',
    'auth/cancelled-popup-request': 'Окно входа закрыто',
    'auth/unauthorized-domain': 'Этот адрес сайта не разрешён в настройках Firebase',
    'auth/operation-not-allowed': 'Этот способ входа не включён в настройках Firebase',
    'permission-denied': 'Нет доступа к облаку — проверьте правила Firestore',
    'unavailable': 'Нет связи с сервером',
  }
  if (known[code])
    return known[code]
  if ((e as Error)?.name === 'OperationError')
    return 'Неверный пароль или код'
  return (e as Error)?.message || 'Что-то пошло не так'
}

async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
  set({ busy: true, error: '' })
  try {
    return await fn()
  }
  catch (e) {
    console.error(e)
    set({ error: message(e) })
  }
  finally {
    set({ busy: false })
  }
}

// ——— Вход ———

export const signInGoogle = () => run(async () => {
  const { a, auth } = await firebase()
  await a.signInWithPopup(auth, new a.GoogleAuthProvider())
})

export const signInEmail = (email: string, password: string, create: boolean) => run(async () => {
  const { a, auth } = await firebase()
  await (create ? a.createUserWithEmailAndPassword : a.signInWithEmailAndPassword)(auth, email.trim(), password)
})

export const resetAccountPassword = (email: string) => run(async () => {
  const { a, auth } = await firebase()
  await a.sendPasswordResetEmail(auth, email.trim())
  return true
})

/** Выход: данные на устройстве остаются, синхронизация выключается. */
export const signOut = () => run(async () => {
  const { auth } = await firebase()
  await forget()
  await kvSet(K.uid, undefined)
  await auth.signOut()
  set({ recoveryCode: null, needPassword: false, lastAt: null, encrypted: false })
})

// ——— Подключение и шифрование ———

/** Облака нет (удалили) — включить синхронизацию заново с данными этого устройства. */
export const enableSync = () => run(attachCloud)

/** Облако зашифровано: ввод пароля (или кода восстановления) на этом устройстве. */
export const unlock = (secret: string, byCode: boolean) => run(async () => {
  const doc = await readCloud()
  if (!doc) {
    set({ cloud: false, phase: 'locked' })
    throw new Error('В облаке пока нет данных')
  }
  if (!isEnc(doc))
    return attachCloud()
  const k = byCode
    ? await unwrapWithCode(doc.wrapRc!.toUint8Array(), secret)
    : await unwrapWithPassword({ salt: doc.salt!.toUint8Array(), iter: doc.iter!, wrapped: doc.wrapPw!.toUint8Array() }, secret)
  const remote = await decode(doc, k)
  set({ needPassword: byCode })
  await joinRemote(remote, doc.rev, k)
})

/** Решение при первом подключении устройства с данными. */
export const join = (how: 'merge' | 'cloud') => run(async () => {
  if (pending)
    await take(pending.remote, pending.rev, pending.key, how === 'merge')
  pending = null
})

/**
 * Перезаписывает облако данными этого устройства в другом режиме (включить/выключить шифрование).
 * Если облако успело измениться на другом устройстве — сначала синхронизируемся.
 */
async function rewrite(k: CryptoKey | null, extra: (fs: FB['fs']) => Record<string, unknown>) {
  await syncNow()
  const local = host?.get()
  if (!local)
    return
  const { fs, db } = await firebase()
  const r = await ref()
  const blob = await encode(local, k)
  const next = await fs.runTransaction(db, async (tr) => {
    const snap = await tr.get(r)
    if (!snap.exists())
      throw new Error('Данных в облаке нет — включите синхронизацию заново')
    if ((snap.data() as CloudDoc).rev !== rev)
      throw new Error('Данные только что изменились на другом устройстве — попробуйте ещё раз')
    tr.update(r, { ...extra(fs), enc: !!k, data: fs.Bytes.fromUint8Array(blob), rev: rev + 1, updatedAt: fs.serverTimestamp() })
    return rev + 1
  })
  await connect(k)
  await remember(local, next)
}

/** Включить сквозное шифрование: новый ключ, завёрнутый паролем и кодом восстановления. */
export const enableEncryption = (password: string) => run(async () => {
  const k = await newDataKey()
  const code = newRecoveryCode()
  const pw = await wrapWithPassword(k, password)
  const rc = await wrapWithCode(k, code)
  await rewrite(k, fs => ({ iter: pw.iter, salt: fs.Bytes.fromUint8Array(pw.salt), wrapPw: fs.Bytes.fromUint8Array(pw.wrapped), wrapRc: fs.Bytes.fromUint8Array(rc) }))
  set({ recoveryCode: code, needPassword: false })
  return true
})

/** Выключить шифрование: данные в облаке снова без пароля, на других устройствах ничего вводить не нужно. */
export const disableEncryption = () => run(async () => {
  await rewrite(null, fs => ({ iter: fs.deleteField(), salt: fs.deleteField(), wrapPw: fs.deleteField(), wrapRc: fs.deleteField() }))
  set({ recoveryCode: null, needPassword: false })
})

export const changePassword = (password: string) => run(async () => {
  if (!key)
    return
  const { fs } = await firebase()
  const pw = await wrapWithPassword(key, password)
  await fs.updateDoc(await ref(), { iter: pw.iter, salt: fs.Bytes.fromUint8Array(pw.salt), wrapPw: fs.Bytes.fromUint8Array(pw.wrapped) })
  set({ needPassword: false })
  return true
})

export const renewRecoveryCode = () => run(async () => {
  if (!key)
    return
  const { fs } = await firebase()
  const code = newRecoveryCode()
  await fs.updateDoc(await ref(), { wrapRc: fs.Bytes.fromUint8Array(await wrapWithCode(key, code)) })
  set({ recoveryCode: code })
})

export const ackRecoveryCode = () => set({ recoveryCode: null })

/** Удаляет данные из облака. На устройствах всё остаётся. */
export const deleteCloud = () => run(async () => {
  const { fs } = await firebase()
  await fs.deleteDoc(await ref())
  await forget()
  set({ phase: 'locked', cloud: false, encrypted: false, recoveryCode: null, needPassword: false, lastAt: null })
})

// ——— Обмен ———

let chain: Promise<void> = Promise.resolve()
let timer = 0
/** Есть правки, которые ещё не ушли */
let dirty = false

/** Одна синхронизация: читаем облако, сливаем, пишем, если есть что. Запуски идут по очереди. */
export function syncNow(): Promise<void> {
  chain = chain.then(syncOnce, syncOnce)
  return chain
}

async function syncOnce() {
  clearTimeout(timer)
  dirty = false
  const local = host?.get()
  if (state.phase !== 'ready' || !user || !local || !navigator.onLine)
    return
  const k = key
  set({ busy: true })
  try {
    const { fs, db } = await firebase()
    const r = await ref()
    const result = await fs.runTransaction(db, async (tr) => {
      const snap = await tr.get(r)
      if (!snap.exists())
        return 'gone' as const
      const doc = snap.data() as CloudDoc
      const enc = isEnc(doc)
      // шифрование включили на другом устройстве, а ключа здесь нет
      if (enc && !k)
        return 'locked' as const
      // пишем в том режиме, в каком облако сейчас (его могли поменять на другом устройстве)
      const useKey = enc ? k : null
      let next = local
      if (doc.rev !== rev) {
        const { data: remote, outdated } = await decodeFull(doc, useKey)
        next = mergeInto(base, local, remote)
        if (same(next, remote) && !outdated)
          return { data: remote, rev: doc.rev, key: useKey }
      }
      else if (base && same(local, base)) {
        return { data: base, rev, key: useKey }
      }
      tr.update(r, { data: fs.Bytes.fromUint8Array(await encode(next, useKey)), rev: doc.rev + 1, updatedAt: fs.serverTimestamp() })
      return { data: next, rev: doc.rev + 1, key: useKey }
    })
    if (result === 'gone') {
      await forget()
      set({ phase: 'locked', cloud: false, encrypted: false, error: 'Данные в облаке удалены с другого устройства. Включите синхронизацию заново.' })
      return
    }
    if (result === 'locked')
      return lock('На другом устройстве включили шифрование — введите пароль.')
    if (result.key !== key)
      await connect(result.key)
    await remember(result.data, result.rev)
    // за время обмена на устройстве могли что-то поменять — сливаем, а не затираем
    if (result.data !== local)
      host?.apply(cur => mergeInto(local, cur, result.data))
    set({ error: '' })
  }
  catch (e) {
    console.error('Синхронизация', e)
    if ((e as Error)?.name === 'OperationError') {
      // ключ не подходит: шифрование включили заново на другом устройстве
      return lock('Шифрование включили заново на другом устройстве — введите пароль.')
    }
    set({ error: message(e) })
  }
  finally {
    set({ busy: false })
  }
}

/** Данные на устройстве изменились — отправим через пару секунд, собрав правки вместе. */
export function notifyChange() {
  if (state.phase !== 'ready')
    return
  dirty = true
  clearTimeout(timer)
  timer = window.setTimeout(() => void syncNow(), 2000)
}

/** Подключение к приложению. Firebase грузится сразу, только если синхронизация уже была включена. */
export function attach(h: Host): () => void {
  host = h
  if (!firebaseConfig)
    return () => {}
  void kvGet<string>(K.uid).then((uid) => {
    if (uid) {
      set({ phase: 'loading' })
      void firebase().catch(e => set({ phase: 'signed-out', error: message(e) }))
    }
  }).catch(() => {})

  const onVisible = () => {
    if (document.visibilityState === 'visible')
      void syncNow()
    // уходим с экрана — не держим правки в таймере
    else if (dirty)
      void syncNow()
  }
  const onOnline = () => void syncNow()
  // правки с других устройств, пока приложение открыто (чтение раз в пару минут укладывается в бесплатный тариф)
  const tick = window.setInterval(() => document.visibilityState === 'visible' && void syncNow(), 3 * 60_000)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
  return () => {
    host = null
    clearInterval(tick)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onOnline)
  }
}

/** Для страницы настроек: начать загрузку Firebase заранее, чтобы вход был быстрым. */
export function prepare() {
  if (firebaseConfig && state.phase === 'signed-out')
    void firebase().catch(e => set({ error: message(e) }))
}
