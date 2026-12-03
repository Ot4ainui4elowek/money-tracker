/**
 * Синхронизация между устройствами через Firebase (вход — Google или почта, хранение — один документ Firestore).
 * В облаке лежит только зашифрованный на устройстве снимок данных (crypto.ts). Изменения с разных устройств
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
import { decryptJSON, encryptJSON, newDataKey, newRecoveryCode, unwrapWithCode, unwrapWithPassword, wrapWithCode, wrapWithPassword } from './crypto'
import { mergeInto, same } from './merge'

export type Phase = 'off' | 'loading' | 'signed-out' | 'locked' | 'choose' | 'ready'

export interface SyncState {
  /** off — не настроено; locked — вошли, но ключа на устройстве нет; choose — ждём решения, как объединить */
  phase: Phase
  email: string
  /** Есть ли данные в облаке (для locked: ввести пароль или придумать) */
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

const K = { uid: 'sync:uid', key: 'sync:key', base: 'sync:base', rev: 'sync:rev', at: 'sync:at' }
const MAX_BYTES = 950_000 // предел документа Firestore — 1 МиБ

let state: SyncState = {
  phase: firebaseConfig ? 'signed-out' : 'off',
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

let host: Host | null = null
let user: User | null = null
let key: CryptoKey | null = null
let base: Data | null = null
let rev = 0
/** Расшифрованное облако, пока пользователь выбирает: объединить или заменить */
let pending: { remote: Data, rev: number } | null = null

interface CloudDoc {
  v: number
  rev: number
  iter: number
  salt: { toUint8Array: () => Uint8Array }
  wrapPw: { toUint8Array: () => Uint8Array }
  wrapRc: { toUint8Array: () => Uint8Array }
  data: { toUint8Array: () => Uint8Array }
}

async function ref(): Promise<DocumentReference> {
  const { fs, db } = await firebase()
  return fs.doc(db, 'users', user!.uid)
}

async function readCloud(): Promise<CloudDoc | null> {
  const { fs } = await firebase()
  const snap = await fs.getDoc(await ref())
  return snap.exists() ? snap.data() as CloudDoc : null
}

async function forget() {
  key = null
  base = null
  rev = 0
  pending = null
  await Promise.all([K.key, K.base, K.rev, K.at].map(k => kvSet(k, undefined)))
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
    const [k, b, r, at] = await Promise.all([kvGet<CryptoKey>(K.key), kvGet<Data>(K.base), kvGet<number>(K.rev), kvGet<number>(K.at)])
    set({ lastAt: at ?? null })
    if (k) {
      key = k
      base = b ? parseData(b) : null
      rev = r ?? 0
      set({ phase: 'ready' })
      void syncNow()
      return
    }
    set({ phase: 'locked', cloud: !!await readCloud() })
  }
  catch (e) {
    set({ phase: 'locked', error: message(e) })
  }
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
  set({ recoveryCode: null, needPassword: false, lastAt: null })
})

// ——— Ключ шифрования ———

/** Первое включение: создаём ключ, заворачиваем паролем и кодом, отправляем данные. */
export const createVault = (password: string) => run(async () => {
  const data = host?.get()
  if (!data || !user)
    return
  const { fs, db } = await firebase()
  const k = await newDataKey()
  const code = newRecoveryCode()
  const pw = await wrapWithPassword(k, password)
  const blob = await encryptJSON(k, data)
  if (blob.length > MAX_BYTES)
    throw new Error('Данных слишком много для синхронизации')
  const B = fs.Bytes.fromUint8Array
  const r = await ref()
  await fs.runTransaction(db, async (tr) => {
    if ((await tr.get(r)).exists())
      throw new Error('В облаке уже есть данные — обновите страницу и введите пароль')
    tr.set(r, { v: 1, rev: 1, iter: pw.iter, salt: B(pw.salt), wrapPw: B(pw.wrapped), wrapRc: B(await wrapWithCode(k, code)), data: B(blob), updatedAt: fs.serverTimestamp() })
  })
  key = k
  await kvSet(K.key, k)
  await remember(data, 1)
  set({ phase: 'ready', cloud: true, recoveryCode: code })
})

/** Ввод пароля (или кода восстановления) на новом устройстве. */
export const unlock = (secret: string, byCode: boolean) => run(async () => {
  const doc = await readCloud()
  if (!doc) {
    set({ cloud: false })
    throw new Error('В облаке пока нет данных')
  }
  const k = byCode
    ? await unwrapWithCode(doc.wrapRc.toUint8Array(), secret)
    : await unwrapWithPassword({ salt: doc.salt.toUint8Array(), iter: doc.iter, wrapped: doc.wrapPw.toUint8Array() }, secret)
  const remote = parseData(await decryptJSON(k, doc.data.toUint8Array()))
  key = k
  await kvSet(K.key, k)
  set({ needPassword: byCode })
  const local = host?.get()
  // на устройстве ничего не записано — просто берём облако
  if (!local || local.txs.length === 0) {
    await take(remote, doc.rev, false)
    return
  }
  pending = { remote, rev: doc.rev }
  set({ phase: 'choose' })
})

async function take(remote: Data, r: number, mergeLocal: boolean) {
  const local = host?.get()
  host?.apply(cur => (mergeLocal ? mergeInto(null, cur, remote) : remote))
  await remember(remote, r)
  set({ phase: 'ready' })
  // после объединения на устройстве есть то, чего нет в облаке — отправляем
  if (mergeLocal && local)
    void syncNow()
}

/** Решение при первом подключении устройства с данными. */
export const join = (how: 'merge' | 'cloud') => run(async () => {
  if (pending)
    await take(pending.remote, pending.rev, how === 'merge')
  pending = null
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
  set({ phase: 'locked', cloud: false, recoveryCode: null, needPassword: false, lastAt: null })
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
  if (state.phase !== 'ready' || !key || !user || !local || !navigator.onLine)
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
      let next = local
      if (doc.rev !== rev) {
        const remote = parseData(await decryptJSON(k, doc.data.toUint8Array()))
        next = mergeInto(base, local, remote)
        if (same(next, remote))
          return { data: remote, rev: doc.rev }
      }
      else if (base && same(local, base)) {
        return { data: base, rev }
      }
      const blob = await encryptJSON(k, next)
      if (blob.length > MAX_BYTES)
        throw new Error('Данных слишком много для синхронизации')
      tr.update(r, { data: fs.Bytes.fromUint8Array(blob), rev: doc.rev + 1, updatedAt: fs.serverTimestamp() })
      return { data: next, rev: doc.rev + 1 }
    })
    if (result === 'gone') {
      await forget()
      set({ phase: 'locked', cloud: false, error: 'Данные в облаке удалены с другого устройства. Включите синхронизацию заново.' })
      return
    }
    await remember(result.data, result.rev)
    // за время обмена на устройстве могли что-то поменять — сливаем, а не затираем
    if (result.data !== local)
      host?.apply(cur => mergeInto(local, cur, result.data))
    set({ error: '' })
  }
  catch (e) {
    console.error('Синхронизация', e)
    if ((e as Error)?.name === 'OperationError') {
      // ключ не подходит: облако пересоздали на другом устройстве
      await forget()
      set({ phase: 'locked', cloud: true, error: 'Ключ шифрования сменился на другом устройстве — введите пароль заново.' })
      return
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
