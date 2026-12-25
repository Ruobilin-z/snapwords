import { mkdir, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const base = process.env.BASE_URL || 'http://localhost:4173'
const outDir = 'docs/screenshots'
await rm(outDir, { recursive: true, force: true })
await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
})
const page = await context.newPage()
page.on('pageerror', (error) => console.log('[pageerror]', error.message))

const wait = (ms) => page.waitForTimeout(ms)
const norm = (text) => text.replace(/\s+/g, ' ').trim()
async function until(fn, label, timeout = 15000) {
  const start = Date.now()
  let last
  while (Date.now() - start < timeout) {
    try {
      last = await fn()
      if (last) return last
    } catch (error) {
      last = error.message
    }
    await wait(120)
  }
  throw new Error(`Timed out: ${label} (${last})`)
}
async function shot(name, opts = {}) {
  await page.screenshot({ path: `${outDir}/${name}.png`, ...opts })
  console.log('  saved', name)
}
async function toastsGone() {
  await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 5000 }).catch(() => undefined)
}
async function upload(file) {
  await page.locator('[data-testid="gallery-input"]').setInputFiles(resolve(`tests/fixtures/${file}`))
  await page.waitForSelector('.recognition')
}
async function backHome() {
  await page.locator('[data-testid="detail-back"]').click()
  await page.waitForSelector('.home-page')
  await toastsGone()
  await wait(1000)
  await page.evaluate(() => window.scrollTo(0, 0))
  await wait(250)
}
const labelByText = (text) =>
  page.locator('.ann-label').filter({ has: page.locator('.ann-text-en', { hasText: new RegExp(`^${text}$`) }) })

try {
  console.log('Generating curated screenshots...')
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.waitForSelector('.home-page')
  await page.waitForFunction(() => document.fonts.status === 'loaded')
  await wait(900)

  // 第一张：书桌一角（下载模型进度、识别、改错、只看圆点）
  await upload('desk.jpg')
  await page.waitForSelector('.model-progress', { timeout: 240000 })
  await wait(1000)
  await shot('07-recognition')
  await page.waitForURL(/#\/photo\//, { timeout: 240000 })
  await page.waitForSelector('.word-card')
  await until(async () => (await page.locator('.ann-label').count()) > 0, 'desk labels')
  await wait(3200)

  await labelByText('pen').first().click({ position: { x: 12, y: 22 } })
  await page.waitForSelector('.word-card--open')
  await wait(450)
  await page.locator('.word-card--open .star-btn').click()
  await until(async () => (await page.locator('.word-card--open .star-btn').getAttribute('class'))?.includes('is-on'), 'starred')
  await toastsGone()
  await page.waitForTimeout(300)
  await page.locator('.word-card--open .text-action', { hasText: '改一下' }).click()
  await page.waitForSelector('.sheet')
  await page.locator('#word-input').fill('pencil')
  await until(async () => (await page.locator('.word-preview-head strong').innerText().catch(() => '')) === 'pencil', 'preview')
  await wait(500)
  await shot('06-edit-word')
  await page.locator('.word-submit').click()
  await until(async () => (await page.locator('.sheet').count()) === 0, 'sheet closed')
  await until(async () => (await page.locator('.word-card--open .big-word').innerText()) === 'pencil', 'pencil open')
  await toastsGone()
  await wait(300)

  await page.locator('.title-edit-btn').click()
  await page.locator('.title-input').fill('书桌一角')
  await page.locator('.title-input').press('Enter')
  await until(async () => norm(await page.locator('.detail-title').innerText()).startsWith('书桌一角'), 'renamed')
  await toastsGone()
  await wait(450)
  await page.evaluate(() => window.scrollTo(0, 0))
  await wait(300)
  await shot('03-photo-detail-viewport')
  await page.evaluate(() => {
    const el = document.querySelector('.word-card--open')
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 72)
  })
  await wait(450)
  await shot('04-word-card')

  await page.locator('[data-testid="mode-dots"]').click()
  await wait(250)
  await page.evaluate(() => window.scrollTo(0, 0))
  await wait(200)
  await page.locator('.ann-dot').first().click()
  await wait(500)
  await shot('05-dot-mode')
  await page.locator('[data-testid="mode-cards"]').click()
  await wait(350)
  await backHome()

  // 第二张：午餐（用户反馈的照片）
  await upload('lunch.jpg')
  await page.waitForURL(/#\/photo\//, { timeout: 180000 })
  await page.waitForSelector('.word-card')
  await until(async () => (await page.locator('.ann-label').count()) >= 9, 'lunch labels')
  await wait(3200)
  await page.waitForFunction(() => document.fonts.status === 'loaded')
  await wait(400)
  await shot('19-lunch-detail')
  await backHome()

  await toastsGone()
  await page.evaluate(() => window.scrollTo(0, 0))
  await wait(1000)
  await shot('01-home-top')
  const photosTop = await page.evaluate(() => {
    const el = document.querySelector('.home-photos')
    return el ? el.getBoundingClientRect().top + window.scrollY : 0
  })
  await page.evaluate((top) => window.scrollTo(0, top - 16), photosTop)
  await wait(500)
  await shot('02-home-photos')

  // 照片库与收藏
  await page.locator('.nav-item', { hasText: '照片' }).click()
  await page.waitForSelector('.month-group')
  await page.waitForFunction(() => document.fonts.status === 'loaded')
  await wait(700)
  await shot('08-photo-library')
  await page.locator('.nav-item', { hasText: '收藏' }).click()
  await page.waitForSelector('.fav-card')
  await wait(700)
  await shot('09-favorites')

  // 小组件工作室
  await page.locator('.nav-item', { hasText: '首页' }).click()
  await page.waitForSelector('.home-page')
  await page.locator('.widget-shortcut').click()
  await page.waitForSelector('.widget-studio-page')
  await wait(600)
  await page.locator('[data-testid="widget-size-large"]').click()
  await wait(500)
  await shot('10-widget-studio', { fullPage: true })

  // 独立小组件页面：小 / 中 / 大
  const wp = await context.newPage()
  await wp.setViewportSize({ width: 520, height: 520 })
  await wp.goto(`${base}/widget.html?size=small`, { waitUntil: 'networkidle' })
  await wp.waitForSelector('.widget-shell--small')
  await wp.waitForFunction(() => document.fonts.status === 'loaded')
  await wp.waitForTimeout(500)
  await wp.screenshot({ path: `${outDir}/11-widget-small.png` })
  console.log('  saved 11-widget-small')
  await wp.setViewportSize({ width: 880, height: 500 })
  await wp.goto(`${base}/widget.html?size=medium`, { waitUntil: 'networkidle' })
  await wp.waitForSelector('.widget-shell--medium .w-photo img')
  await wp.waitForTimeout(500)
  await wp.screenshot({ path: `${outDir}/12-widget-medium.png` })
  console.log('  saved 12-widget-medium')
  await wp.setViewportSize({ width: 880, height: 700 })
  await wp.goto(`${base}/widget.html?size=large`, { waitUntil: 'networkidle' })
  await wp.waitForSelector('.widget-shell--large .w-photo img')
  await wp.waitForTimeout(500)
  await wp.screenshot({ path: `${outDir}/13-widget-large.png` })
  console.log('  saved 13-widget-large')
  await wp.close()

  // 复习流程
  await page.locator('a[aria-label="返回首页"]').click()
  await page.waitForSelector('.home-page')
  await page.locator('.nav-item', { hasText: '复习' }).click()
  await page.waitForSelector('.review-hero-card')
  await wait(700)
  await shot('14-review-landing')
  const total = Number.parseInt((await page.locator('.review-hero-number').innerText()).trim(), 10)
  console.log('  due words for review:', total)
  await page.locator('.review-hero-actions .btn-primary').click()
  await page.waitForURL(/#\/review\/session\/due/)
  await page.waitForSelector('[data-testid="review-card"]')
  await wait(600)
  await shot('15-review-question')
  for (let i = 0; i < total; i += 1) {
    await until(async () => (await page.locator('[data-testid="review-reveal"]').count()) === 1, `reveal ${i + 1}`)
    if (i === 0) {
      await page.locator('[data-testid="review-reveal"]').click()
      await until(async () => (await page.locator('.flash-word').count()) === 1, 'answer shown')
      await wait(500)
      await shot('16-review-answer')
      await page.locator('[data-testid="review-unknown"]').click()
    } else {
      await page.locator('[data-testid="review-reveal"]').click()
      await until(async () => (await page.locator('[data-testid="review-known"]').count()) === 1, `known ${i + 1}`)
      await page.locator('[data-testid="review-known"]').click()
    }
    await page.waitForTimeout(280)
  }
  await until(async () => (await page.locator('.flash-chip.is-repeat').count()) === 1, 'repeat card')
  await wait(400)
  await shot('16b-review-repeat')
  await page.locator('[data-testid="review-reveal"]').click()
  await until(async () => (await page.locator('[data-testid="review-known"]').count()) === 1, 'repeat known')
  await page.locator('[data-testid="review-known"]').click()
  await page.waitForSelector('[data-testid="review-summary"]')
  await page.waitForTimeout(800)
  await shot('17-review-summary')
  await page.locator('[data-testid="summary-back"]').click()
  await page.waitForSelector('.review-hero-card')
  await wait(700)
  await shot('18-review-caught-up')

  // 空状态（全新上下文）
  const emptyContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  const ep = await emptyContext.newPage()
  await ep.goto(base, { waitUntil: 'networkidle' })
  await ep.waitForSelector('.home-page')
  await ep.waitForFunction(() => document.fonts.status === 'loaded')
  await ep.waitForTimeout(950)
  await ep.screenshot({ path: `${outDir}/00-home-empty.png` })
  await emptyContext.close()
  console.log('  saved 00-home-empty')

  console.log('Screenshots done.')
} catch (error) {
  console.error('SCREENSHOT SCRIPT FAILED:', error)
  await page.screenshot({ path: `${outDir}/failure.png`, fullPage: true }).catch(() => undefined)
  process.exitCode = 1
} finally {
  await browser.close()
}
