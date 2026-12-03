// Рисует PNG-иконки из public/icons/icon.svg (нужен Playwright с Chromium).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

// Playwright ставится глобально, поэтому require, а не import
const { chromium } = createRequire(import.meta.url)('playwright')

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
const svg = readFileSync(join(dir, 'icon.svg'), 'utf8')
const b64 = Buffer.from(svg).toString('base64')

const targets = [
  { file: 'icon-192.png', size: 192, pad: 0, bg: 'transparent' },
  { file: 'icon-512.png', size: 512, pad: 0, bg: 'transparent' },
  // iOS и maskable: квадрат без прозрачности и скругления (ОС скругляет сама)
  { file: 'apple-touch-icon.png', size: 180, pad: 0, bg: '#4f46e5', square: true },
  { file: 'maskable-512.png', size: 512, pad: 0, bg: '#4f46e5', square: true },
]

const browser = await chromium.launch()
for (const t of targets) {
  const page = await browser.newPage({ viewport: { width: t.size, height: t.size } })
  const inner = Math.round(t.size * (1 - t.pad * 2))
  // square: убираем скругление фона, ОС скруглит сама
  const src = t.square ? svg.replace('rx="112"', 'rx="0"') : svg
  const data = t.square ? Buffer.from(src).toString('base64') : b64
  await page.setContent(`<html><body style="margin:0;background:${t.bg};display:grid;place-items:center;width:${t.size}px;height:${t.size}px">
    <img src="data:image/svg+xml;base64,${data}" width="${inner}" height="${inner}"></body></html>`)
  await page.screenshot({ path: join(dir, t.file), omitBackground: t.bg === 'transparent' })
  await page.close()
}
await browser.close()
console.log('icons done')
