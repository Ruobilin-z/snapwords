import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const base = process.env.BASE_URL || 'http://localhost:4173'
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
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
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
    await page.waitForTimeout(120)
  }
  throw new Error(`Timed out: ${label} (last: ${last})`)
}
const log = (msg) => console.log(`  ✓ ${msg}`)

try {
  console.log('— 额外流程验证')
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.waitForSelector('.home-page')
  assert.equal(await page.locator('[data-testid="camera-input"]').getAttribute('capture'), 'environment')
  assert.equal(await page.locator('[data-testid="camera-input"]').getAttribute('accept'), 'image/*')
  log('拍照输入使用后置摄像头 capture=environment')

  await page.locator('[data-testid="gallery-input"]').setInputFiles(resolve('tests/fixtures/coffee.jpg'))
  await page.waitForURL(/#\/photo\//, { timeout: 90000 })
  await page.waitForSelector('.word-card')
  await page.waitForTimeout(3200)
  const wordsBefore = await page.locator('.word-en').allInnerTexts()
  console.log('  coffee words:', wordsBefore.join(', '))
  assert.ok(wordsBefore.length >= 3)
  assert.ok(
    ['coffee', 'spoon', 'table', 'person'].every((word) => wordsBefore.includes(word)),
    `coffee photo should include coffee/spoon/table/person, got: ${wordsBefore.join(', ')}`,
  )
  assert.ok(
    !wordsBefore.includes('donut') && !wordsBefore.includes('fork') && !wordsBefore.includes('knife'),
    `coffee photo should not contain donut/fork/knife, got: ${wordsBefore.join(', ')}`,
  )
  log('咖啡照片识别出咖啡、勺子、桌子、人物，且没有 donut / fork / knife 误检')

  // 标题编辑
  await page.locator('.title-edit-btn').click()
  await page.locator('.title-input').fill('早晨的咖啡')
  await page.locator('.title-input').press('Enter')
  await until(async () => norm(await page.locator('.detail-title').innerText()).startsWith('早晨的咖啡'), 'title renamed')
  log('照片标题可以修改并保存')

  // 打开第一张单词卡并点击发音按钮
  const firstWord = wordsBefore[0]
  await page.locator('.word-card').first().locator('.word-row-main').click()
  await until(async () => norm(await page.locator('.word-card--open .big-word').innerText()) === firstWord, 'open first word')
  await page.locator('.word-card--open .word-open-actions .speak-btn').click()
  await page.waitForTimeout(300)
  log('发音按钮可以点击')

  // 在线查词：stapler 不在本地词库
  await page.locator('.word-card--open .text-action', { hasText: '改一下' }).click()
  await page.waitForSelector('.sheet')
  await page.locator('#word-input').fill('stapler')
  await until(async () => (await page.locator('.word-preview-note').count()) === 1, 'online lookup note')
  await page.locator('.word-submit').click()
  await until(async () => (await page.locator('.sheet').count()) === 0, 'online edit saved', 20000)
  await until(async () => (await page.locator('.word-card--open .big-word').innerText()) === 'stapler', 'word stapler', 5000)
  const staplerText = norm(await page.locator('.word-card--open').innerText())
  console.log('  stapler card:', staplerText.slice(0, 180))
  assert.match(staplerText, /stapler/)
  assert.match(staplerText, /ˈsteɪpl/)
  assert.match(staplerText, /订书机/)
  log('词库外的词会联网补全音标、中文释义和例句')
  await page.locator('.word-card--open .text-action', { hasText: '改一下' }).click()
  await page.waitForSelector('.sheet')
  await page.locator('#word-input').fill('mug')
  await page.locator('.word-submit').click()
  await until(async () => (await page.locator('.sheet').count()) === 0, 'mug saved')
  await until(async () => (await page.locator('.word-card--open .big-word').innerText()) === 'mug', 'word mug back')
  const wordCount = await page.locator('.word-list .word-card').count()

  // 回到首页进入复习
  await page.locator('[data-testid="detail-back"]').click()
  await page.waitForSelector('.home-page')
  await page.locator('.nav-item', { hasText: '复习' }).click()
  await page.waitForSelector('.review-hero-card')
  await page.locator('.review-hero-actions .btn-primary').click()
  await page.waitForURL(/#\/review\/session\/due/)
  await page.waitForSelector('[data-testid="review-card"]')
  await until(async () => (await page.locator('[data-testid="review-reveal"]').count()) === 1, 'first reveal')
  await page.locator('[data-testid="review-reveal"]').click()
  await until(async () => (await page.locator('[data-testid="review-known"]').count()) === 1, 'known button')
  await page.locator('[data-testid="review-known"]').click()
  await until(async () => (await page.locator('[data-testid="review-reveal"]').count()) === 1, 'second question')
  log('回答一题后进入下一题')

  // 中途退出，进度应保存并可在复习页继续
  await page.locator('[data-testid="review-exit"]').click()
  await page.waitForSelector('.review-hero-card')
  const resumeHero = norm(await page.locator('.review-hero-card').innerText())
  assert.match(resumeHero, /继续复习/)
  assert.match(resumeHero, new RegExp(`${wordCount - 1} 个词还没练完`))
  assert.match(resumeHero, new RegExp(`已练 1 / ${wordCount} 个词`))
  log('中途离开后，复习页显示「继续复习」及保存的进度')
  await page.locator('.review-hero-actions .btn-primary').click()
  await page.waitForSelector('[data-testid="review-card"]')
  await until(async () => norm(await page.locator('.session-progress-labels').innerText()).includes('已练 1 /'), 'progress restored')
  assert.equal(await page.locator('[data-testid="review-reveal"]').count(), 1)
  log('点击继续复习回到上次未完成的题目')

  // 刷新页面后仍能继续
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid="review-card"]')
  assert.match(norm(await page.locator('.session-progress-labels').innerText()), /已练 1 \//)
  assert.equal(await page.locator('[data-testid="review-reveal"]').count(), 1)
  log('刷新后进行中的复习会话仍然保留')

  // 完成本轮
  for (let i = 1; i < wordCount; i += 1) {
    await until(async () => (await page.locator('[data-testid="review-reveal"]').count()) === 1, `question ${i}`)
    await page.locator('[data-testid="review-reveal"]').click()
    await until(async () => (await page.locator('[data-testid="review-known"]').count()) === 1, `known ${i}`)
    await page.locator('[data-testid="review-known"]').click()
    await page.waitForTimeout(280)
  }
  await page.waitForSelector('[data-testid="review-summary"]')
  log('继续完成剩余题目后进入总结页')

  // 从总结页直接开始新一轮：组件必须重新初始化，不能停留在旧总结
  const nextRound = page.locator('.summary-actions .btn-dark-outline', { hasText: '再练一轮' })
  if ((await nextRound.count()) > 0) {
    await nextRound.click()
    await page.waitForURL(/fresh=1/)
    await page.waitForSelector('[data-testid="review-card"]', { timeout: 10000 })
    assert.equal(await page.locator('[data-testid="review-summary"]').count(), 0)
    assert.match(norm(await page.locator('.session-progress-labels').innerText()), /已练 0 \//)
    log('总结页的「再练一轮」会开始全新会话')
    await page.locator('[data-testid="review-exit"]').click()
    await page.waitForSelector('.review-hero-card')
    assert.match(norm(await page.locator('.review-hero-card').innerText()), /继续复习/)
    log('新一轮中途退出后同样可以继续')
  } else {
    console.log('  (没有「再练一轮」按钮，跳过)')
  }

  // 极窄屏无横向溢出
  const narrow = await browser.newContext({
    viewport: { width: 320, height: 700 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  const np = await narrow.newPage()
  await np.goto(base, { waitUntil: 'networkidle' })
  await np.waitForSelector('.home-page')
  const overflowHome = await np.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  await np.goto(`${base}/#/widget`, { waitUntil: 'networkidle' })
  await np.waitForSelector('.widget-studio-page')
  const overflowWidget = await np.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  await np.goto(`${base}/#/review`, { waitUntil: 'networkidle' })
  await np.waitForSelector('.review-hero-card')
  const overflowReview = await np.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  assert.ok(overflowHome <= 0 && overflowWidget <= 0 && overflowReview <= 0, `overflow: ${overflowHome}/${overflowWidget}/${overflowReview}`)
  log('320px 窄屏下首页、小组件、复习页均无横向溢出')
  await narrow.close()

  console.log('\nEXTRA FLOWS PASSED')
  console.log('page errors:', errors.length ? errors : 'none')
} catch (error) {
  console.error('EXTRA TEST FAILED:', error)
  await page.screenshot({ path: 'tests/shots/extra-failure.png', fullPage: true }).catch(() => undefined)
  process.exitCode = 1
} finally {
  await browser.close()
}
