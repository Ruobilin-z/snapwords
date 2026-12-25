import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

/**
 * 用户反馈的午餐照片回归测试：
 * 必须认出 8 种词（鸡蛋两个实例共 9 个标注），不能把金属餐盘格、碗或筷子误认成别的物体。
 */
const base = process.env.BASE_URL || 'http://localhost:4173'
const outDir = 'tests/shots'
await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
})
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

const expectedWords = [
  'egg',
  'tray',
  'chopsticks',
  'porridge',
  'steamed bun',
  'shredded potato',
  'spoon',
  'yogurt',
]
const expectedLabelCounts = {
  egg: 2,
  tray: 1,
  chopsticks: 1,
  porridge: 1,
  'steamed bun': 1,
  'shredded potato': 1,
  spoon: 1,
  yogurt: 1,
}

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
    await page.waitForTimeout(120)
  }
  throw new Error(`Timed out waiting for ${label} (last: ${last})`)
}

function check(condition, message) {
  assert.ok(condition, message)
  console.log(`  ✓ ${message}`)
}

function inRange(value, min, max) {
  return value >= min && value <= max
}

let failed = false
try {
  console.log('— 午餐照片识别验证')
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.home-page')
  const started = Date.now()
  await page.locator('[data-testid="gallery-input"]').setInputFiles(resolve('tests/fixtures/lunch.jpg'))
  await page.waitForSelector('.recognition')
  await page.waitForURL(/#\/photo\//, { timeout: 240000 })
  console.log('  recognition ms:', Date.now() - started)
  await page.waitForSelector('.word-card')
  await until(async () => (await page.locator('.ann-label').count()) === 9, 'nine annotation labels', 60000)
  await page.waitForTimeout(3200)
  await page.waitForFunction(() => document.fonts.status === 'loaded')

  const words = (await page.locator('.word-en').allInnerTexts()).sort()
  console.log('  words:', words.join(', '))
  assert.deepEqual(words, [...expectedWords].sort())
  check(true, '只识别出午餐里的 8 种物品，没有 milk / juice / fork / bowl / cookie 等误检')

  const labelCounts = {}
  for (const text of await page.locator('.ann-text-en').allInnerTexts()) {
    labelCounts[text] = (labelCounts[text] ?? 0) + 1
  }
  console.log('  label counts:', JSON.stringify(labelCounts))
  assert.deepEqual(labelCounts, expectedLabelCounts)
  check(true, '两个鸡蛋各有一个标注，其余物品各一个标注（共 9 个）')

  const layout = await page.evaluate(() => {
    const frame = document.querySelector('.photo-frame')?.getBoundingClientRect()
    if (!frame) return { error: 'no-photo-frame' }
    const labels = [...document.querySelectorAll('.ann-label')].map((el) => {
      const r = el.getBoundingClientRect()
      const en = el.querySelector('.ann-text-en')
      const ipa = el.querySelector('.ann-text-ipa')
      return {
        text: en?.textContent ?? '',
        rect: { x: r.left - frame.left, y: r.top - frame.top, w: r.width, h: r.height },
        clipped: Boolean(en && en.scrollWidth > en.clientWidth + 1) || Boolean(ipa && ipa.scrollWidth > ipa.clientWidth + 1),
      }
    })
    const dots = [...document.querySelectorAll('.ann-dot')].map((el) => {
      const r = el.getBoundingClientRect()
      const wrapper = el.parentElement
      return {
        text: wrapper?.querySelector('.ann-text-en')?.textContent ?? '',
        x: (r.left + r.width / 2 - frame.left) / frame.width,
        y: (r.top + r.height / 2 - frame.top) / frame.height,
      }
    })
    let overlaps = 0
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) {
        const a = labels[i].rect
        const b = labels[j].rect
        if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) overlaps += 1
      }
    }
    const overflow = labels.filter(
      (l) => l.rect.x < -1 || l.rect.y < -1 || l.rect.x + l.rect.w > frame.width + 1 || l.rect.y + l.rect.h > frame.height + 1,
    ).length
    let coveredDots = 0
    for (const dot of dots) {
      const px = dot.x * frame.width
      const py = dot.y * frame.height
      if (
        labels.some(
          (l) => px > l.rect.x && px < l.rect.x + l.rect.w && py > l.rect.y && py < l.rect.y + l.rect.h,
        )
      ) {
        coveredDots += 1
      }
    }
    return {
      labelCount: labels.length,
      dotCount: dots.length,
      overlaps,
      overflow,
      clipped: labels.filter((l) => l.clipped).length,
      coveredDots,
      dots,
    }
  })
  console.log('  layout:', JSON.stringify(layout, (key, value) => (key === 'dots' ? undefined : value)))
  check(layout.labelCount === 9 && layout.dotCount === 9, '照片上有 9 个标签和 9 个圆点')
  check(layout.overlaps === 0, '标签自动避让，没有互相重叠')
  check(layout.overflow === 0, '所有标签都在照片范围内')
  check(layout.clipped === 0, '英文和音标完整显示，没有被省略号截断')
  check(layout.coveredDots === 0, '标签没有盖住任何圆点')

  const dots = layout.dots
  const dot = (text) => dots.find((item) => item.text === text)
  const eggs = dots.filter((item) => item.text === 'egg').sort((a, b) => a.x - b.x)
  assert.equal(eggs.length, 2)
  check(
    eggs[0].x > 0.44 && eggs[0].x < 0.56 && eggs[0].y > 0.15 && eggs[0].y < 0.3,
    '左边鸡蛋的圆点落在左边鸡蛋上',
  )
  check(
    eggs[1].x > 0.51 && eggs[1].x < 0.64 && eggs[1].y > 0.25 && eggs[1].y < 0.4,
    '右边鸡蛋的圆点落在右边鸡蛋上',
  )
  const checks = [
    ['porridge', 0.03, 0.16, 0.42, 0.58, '粥的圆点落在左侧碗里的粥上'],
    ['spoon', 0.11, 0.22, 0.19, 0.36, '勺子的圆点落在勺柄上'],
    ['chopsticks', 0.86, 1.0, 0.32, 0.56, '筷子的圆点落在右侧筷子上'],
    ['shredded potato', 0.69, 0.86, 0.19, 0.37, '土豆丝的圆点落在右上格土豆丝上'],
    ['steamed bun', 0.58, 0.77, 0.54, 0.73, '包子的圆点落在包子上'],
    ['yogurt', 0.22, 0.46, 0.49, 0.73, '酸奶的圆点落在酸奶包装上'],
    ['tray', 0.27, 0.68, 0.34, 0.62, '餐盘的圆点落在餐盘上，而不是食物上'],
  ]
  for (const [word, x1, x2, y1, y2, message] of checks) {
    const found = dot(word)
    assert.ok(found, `missing dot for ${word}`)
    check(inRange(found.x, x1, x2) && inRange(found.y, y1, y2), message)
  }

  // 只看圆点模式下仍能逐个点开答案
  await page.locator('[data-testid="mode-dots"]').click()
  await until(async () => (await page.locator('.ann-label').count()) === 0, 'labels hidden')
  await page.locator('.ann-dot').first().click()
  await until(async () => (await page.locator('.ann-label').count()) === 1, 'dot reveals label')
  check(true, '只看圆点模式隐藏全部答案，点圆点才显示对应单词')

  console.log('\nLUNCH RECOGNITION PASSED')
  if (errors.length) console.log('  page errors (ignored for image loads):', errors.slice(0, 3))
} catch (error) {
  failed = true
  console.error('\nLUNCH RECOGNITION FAILED:', error)
  await page.screenshot({ path: `${outDir}/lunch-failure.png`, fullPage: true }).catch(() => undefined)
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
