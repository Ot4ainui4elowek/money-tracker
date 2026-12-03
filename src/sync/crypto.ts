/**
 * Сквозное шифрование (включается по желанию; по умолчанию данные лежат в облаке без него). Данные шифруются ключом данных (AES-GCM 256) на устройстве,
 * в облако уходят только шифротекст и ключ данных, завёрнутый:
 *  - ключом из пароля шифрования (PBKDF2-SHA256),
 *  - ключом из кода восстановления (на случай забытого пароля).
 * Ни пароль, ни код, ни ключ данных на сервер не попадают — владелец проекта видит только шум.
 */

const PBKDF2_ITER = 600_000
const enc = new TextEncoder()
const dec = new TextDecoder()

const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n))

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let i = 0
  for (const p of parts) {
    out.set(p, i)
    i += p.length
  }
  return out
}

export const newDataKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])

async function passwordKey(password: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey'])
}

// Код восстановления — 160 случайных бит: перебор невозможен и без медленного PBKDF2
async function codeKey(code: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(`money-tracker:${normalizeCode(code)}`))
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['wrapKey', 'unwrapKey'])
}

async function wrap(key: CryptoKey, kek: CryptoKey): Promise<Uint8Array> {
  const iv = rnd(12)
  return concat(iv, new Uint8Array(await crypto.subtle.wrapKey('raw', key, kek, { name: 'AES-GCM', iv: iv as BufferSource })))
}

async function unwrap(blob: Uint8Array, kek: CryptoKey): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey('raw', blob.slice(12) as BufferSource, kek, { name: 'AES-GCM', iv: blob.slice(0, 12) as BufferSource }, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
}

/** Ключ данных, завёрнутый паролем: соль и число итераций хранятся рядом. */
export interface PasswordWrap { salt: Uint8Array, iter: number, wrapped: Uint8Array }

export async function wrapWithPassword(key: CryptoKey, password: string): Promise<PasswordWrap> {
  const salt = rnd(16)
  return { salt, iter: PBKDF2_ITER, wrapped: await wrap(key, await passwordKey(password, salt, PBKDF2_ITER)) }
}

/** Неверный пароль → ошибка (AES-GCM не сходится по контрольной сумме). */
export async function unwrapWithPassword(w: PasswordWrap, password: string): Promise<CryptoKey> {
  return unwrap(w.wrapped, await passwordKey(password, w.salt, w.iter))
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 32 знака, без похожих 0/O и 1/I

/** Код восстановления: 32 знака группами по 4 — XXXX-XXXX-… */
export function newRecoveryCode(): string {
  const bytes = rnd(32)
  const chars = [...bytes].map(b => ALPHABET[b % 32]).join('')
  return chars.match(/.{4}/g)!.join('-')
}

export const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')

export async function wrapWithCode(key: CryptoKey, code: string): Promise<Uint8Array> {
  return wrap(key, await codeKey(code))
}

export async function unwrapWithCode(blob: Uint8Array, code: string): Promise<CryptoKey> {
  return unwrap(blob, await codeKey(code))
}

// Формат шифротекста: [версия=1][сжато 0/1][iv 12 байт][AES-GCM]
async function pipe(bytes: Uint8Array, stream: GenericTransformStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

const canZip = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'

export async function encryptJSON(key: CryptoKey, value: unknown): Promise<Uint8Array> {
  let body: Uint8Array = enc.encode(JSON.stringify(value))
  const zip = canZip()
  if (zip)
    body = await pipe(body, new CompressionStream('gzip'))
  const iv = rnd(12)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, body as BufferSource))
  return concat(new Uint8Array([1, zip ? 1 : 0]), iv, ct)
}

/** Без шифрования: [версия=2][сжато 0/1][JSON] — защищено только входом в аккаунт и правилами Firestore. */
export async function packPlain(value: unknown): Promise<Uint8Array> {
  let body: Uint8Array = enc.encode(JSON.stringify(value))
  const zip = canZip()
  if (zip)
    body = await pipe(body, new CompressionStream('gzip'))
  return concat(new Uint8Array([2, zip ? 1 : 0]), body)
}

export async function unpackPlain(blob: Uint8Array): Promise<unknown> {
  if (blob[0] !== 2)
    throw new Error('Неизвестный формат данных в облаке — обновите приложение')
  let body: Uint8Array = blob.slice(2)
  if (blob[1] === 1)
    body = await pipe(body, new DecompressionStream('gzip'))
  return JSON.parse(dec.decode(body))
}

export async function decryptJSON(key: CryptoKey, blob: Uint8Array): Promise<unknown> {
  if (blob[0] !== 1)
    throw new Error('Неизвестный формат данных в облаке — обновите приложение')
  const iv = blob.slice(2, 14)
  let body: Uint8Array = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, blob.slice(14) as BufferSource))
  if (blob[1] === 1)
    body = await pipe(body, new DecompressionStream('gzip'))
  return JSON.parse(dec.decode(body))
}
