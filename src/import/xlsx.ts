/**
 * Минимальное чтение .xlsx без библиотек: zip → XML первого листа → строки.
 * Распаковка — DecompressionStream('deflate-raw') браузера, разбор XML — DOMParser.
 */

export type Cell = string | number | null

interface ZipEntry { name: string, method: number, compSize: number, offset: number }

function readEntries(buf: ArrayBuffer): Map<string, ZipEntry> {
  const v = new DataView(buf)
  // Конец центрального каталога: ищем сигнатуру 0x06054b50 с конца файла
  let eocd = -1
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054B50) {
      eocd = i
      break
    }
  }
  if (eocd < 0)
    throw new Error('Это не файл Excel (.xlsx)')
  const count = v.getUint16(eocd + 10, true)
  let p = v.getUint32(eocd + 16, true)
  const dec = new TextDecoder()
  const entries = new Map<string, ZipEntry>()
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014B50)
      throw new Error('Файл повреждён')
    const method = v.getUint16(p + 10, true)
    const compSize = v.getUint32(p + 20, true)
    const nameLen = v.getUint16(p + 28, true)
    const extraLen = v.getUint16(p + 30, true)
    const commentLen = v.getUint16(p + 32, true)
    const local = v.getUint32(p + 42, true)
    const name = dec.decode(new Uint8Array(buf, p + 46, nameLen))
    // Данные начинаются после локального заголовка (его длины полей могут отличаться от центральных)
    const offset = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
    entries.set(name, { name, method, compSize, offset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

async function readText(buf: ArrayBuffer, e: ZipEntry): Promise<string> {
  const raw = new Uint8Array(buf, e.offset, e.compSize)
  if (e.method === 0)
    return new TextDecoder().decode(raw)
  if (e.method !== 8)
    throw new Error('Неподдерживаемое сжатие в файле')
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).text()
}

function colIndex(ref: string): number {
  let n = 0
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

/** Строки первого листа. Числа остаются числами (даты Excel — дробное число дней). */
export async function readXlsx(file: Blob): Promise<Cell[][]> {
  const buf = await file.arrayBuffer()
  const entries = readEntries(buf)
  const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml')
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'

  const shared: string[] = []
  const sst = entries.get('xl/sharedStrings.xml')
  if (sst) {
    const doc = parse(await readText(buf, sst))
    for (const si of Array.from(doc.getElementsByTagNameNS(ns, 'si')))
      shared.push(Array.from(si.getElementsByTagNameNS(ns, 't')).map(t => t.textContent ?? '').join(''))
  }

  const sheetName = [...entries.keys()].filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0]
  if (!sheetName)
    throw new Error('В файле нет листов')
  const doc = parse(await readText(buf, entries.get(sheetName)!))

  const rows: Cell[][] = []
  for (const row of Array.from(doc.getElementsByTagNameNS(ns, 'row'))) {
    const out: Cell[] = []
    for (const c of Array.from(row.getElementsByTagNameNS(ns, 'c'))) {
      const idx = colIndex(c.getAttribute('r') ?? '')
      const t = c.getAttribute('t')
      const v = c.getElementsByTagNameNS(ns, 'v')[0]?.textContent ?? null
      let value: Cell = null
      if (t === 's')
        value = v === null ? null : shared[Number(v)] ?? ''
      else if (t === 'inlineStr')
        value = Array.from(c.getElementsByTagNameNS(ns, 't')).map(x => x.textContent ?? '').join('')
      else if (t === 'str' || t === 'b' || t === 'e')
        value = v
      else if (v !== null)
        value = Number(v)
      out[idx >= 0 ? idx : out.length] = value
    }
    rows.push(Array.from(out, x => x ?? null))
  }
  return rows
}

/** Дата Excel (дни с 30.12.1899, время — дробная часть) → локальные дата и время. */
export function excelDate(serial: number): Date {
  const ms = Math.round((serial - 25569) * 86400 * 1000)
  const utc = new Date(ms)
  // Excel хранит «настенное» время без пояса: переносим поля как есть
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds())
}
