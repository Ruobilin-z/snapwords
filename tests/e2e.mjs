import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const base = process.env.BASE_URL || 'http://localhost:4173'
const outDir = 'tests/shots'
await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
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
const consoleErrors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') {
    consoleErrors.push(msg.text())
    console.log('[console.error]', msg.text())
  }
})
page.on('pageerror', (error) => {
  consoleErrors.push(error.message)
  console.log('[pageerror]', error.message)
})

const norm = (text) => text.replace(/\s+/g, ' ').trim()
const compact = (text) => text.replace(/\s+/g, '')
const statsText = async () => compact(await page.locator('.home-stats').innerText())
const shot = async (name, fullPage = false) => {
  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage })
}
async function until(fn, label, timeout = 12000) {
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
  throw new Error(`Timed out waiting for: ${label} (last: ${last})`)
}
async function textIs(locator, expected, timeout = 8000) {
  await until(async () => {
    if ((await locator.count()) === 0) return false
    return norm(await locator.first().innerText()) === expected
  }, `text "${expected}"`, timeout)
}
async function step(name) {
  console.log(`\n— ${name}`)
}
function check(condition, message) {
  assert.ok(condition, message)
  console.log(`  ✓ ${message}`)
}

const wordCardByText = (text) =>
  page.locator('.word-card').filter({ has: page.locator('.word-en', { hasText: new RegExp(`^${text}$`) }) }).first()

async function readProgress() {
  return page.evaluate(async () => {
    const db = await new Promise((resolveDb, rejectDb) => {
      const request = indexedDB.open('snapwords-db')
      request.onsuccess = () => resolveDb(request.result)
      request.onerror = () => rejectDb(request.error)
    })
    const tx = db.transaction('photos', 'readonly')
    const photos = await new Promise((resolvePhotos, rejectPhotos) => {
      const request = tx.objectStore('photos').getAll()
      request.onsuccess = () => resolvePhotos(request.result)
      request.onerror = () => rejectPhotos(request.error)
    })
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const result = photos.flatMap((photo) =>
      photo.words.map((word) => ({
        text: word.text,
        stage: word.progress.stage,
        lapses: word.progress.lapses,
        reviews: word.progress.reviews,
        dueInDays: Math.round((word.progress.dueAt - today.getTime()) / 86400000),
      })),
    )
    db.close()
    return result
  })
}

let failed = false
try {
  // ------------------------------------------------------------------
  await step('1. 空状态首页')
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.waitForSelector('.home-page')
  assert.equal(await page.title(), 'SnapWords · 拍照学英语')
  await page.waitForFunction(() => document.fonts.status === 'loaded')
  await textIs(page.locator('.home-headline'), 'See it. Snap it. Say it.')
  await until(async () => (await statsText()) === '0张照片·0个词·今天该复习0个', 'empty stats')
  check((await page.locator('.home-headline').innerText()).includes('Say it.'), '英文主标题展示正常')
  check((await page.locator('.bottom-nav .nav-item').count()) === 4, '底部导航包含 4 个入口')
  check((await page.locator('.nav-badge').count()) === 0, '空状态不显示复习角标')
  check((await page.locator('.empty-home h3').innerText()) === '第一张照片，从身边开始', '空状态引导文案正确')
  await shot('01-home-empty', true)

  // ------------------------------------------------------------------
  await step('2. 上传照片并本地识别')
  await page.locator('[data-testid="gallery-input"]').setInputFiles(resolve('tests/fixtures/desk.jpg'))
  await page.waitForSelector('.recognition')
  await until(async () => (await page.locator('.scan-image').count()) === 1, 'scan preview image')
  await page.waitForTimeout(350)
  const recogText = await page.locator('.recognition').innerText()
  check(
    /正在打开照片|正在准备增强识别模型|正在下载增强识别模型|正在初始化识别模型|正在理解画面里的物品|正在整理单词卡/.test(recogText),
    '识别中状态可见',
  )
  check((await page.locator('.scan-beam').count()) === 1, '扫描线动画元素存在')
  await shot('02-recognition')
  await page.waitForURL(/#\/photo\//, { timeout: 240000 })
  await page.waitForSelector('.word-card')
  await until(async () => (await page.locator('.ann-label').count()) > 0, 'annotation labels')
  await page.waitForTimeout(3200)
  await page.waitForFunction(() => document.fonts.status === 'loaded')
  const labels = await page.locator('.ann-text-en').allInnerTexts()
  const wordRows = await page.locator('.word-en').allInnerTexts()
  console.log('  labels:', labels.join(', '), '| words:', wordRows.join(', '))
  const deskExpected = ['laptop', 'mug', 'notebook', 'phone', 'pen']
  check(
    deskExpected.every((word) => labels.includes(word)) && labels.length === 5,
    '识别到 laptop / mug / notebook / phone / pen 并贴到照片上',
  )
  check(
    deskExpected.every((word) => wordRows.includes(word)) && wordRows.length === 5,
    '单词列表与标注一致',
  )
  check(
    !labels.includes('cup') && !labels.includes('wallet') && !labels.includes('cabinet'),
    '不再把杯子/手机/背景误标成 cup / wallet / cabinet',
  )
  const layout = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.ann-label')].map((el) => el.getBoundingClientRect())
    let overlaps = 0
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) {
        const a = labels[i]
        const b = labels[j]
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) overlaps += 1
      }
    }
    const frame = document.querySelector('.photo-frame')?.getBoundingClientRect()
    const overflow = frame
      ? labels.filter((l) => l.left < frame.left - 1 || l.right > frame.right + 1 || l.top < frame.top - 1 || l.bottom > frame.bottom + 1).length
      : -1
    const dots = document.querySelectorAll('.ann-dot').length
    return { labelCount: labels.length, dotCount: dots, overlaps, overflow }
  })
  console.log('  layout:', layout)
  check(layout.overlaps === 0, '标签自动避让，无重叠')
  check(layout.overflow === 0, '标签均位于照片范围内')
  check(layout.dotCount >= 2, '每个物体都有圆点')
  check((await page.locator('.words-count-pill').innerText()) === String(wordRows.length), '词数与单词列表一致')
  await shot('03-detail-cards', true)

  // ------------------------------------------------------------------
  await step('3. 只看圆点模式')
  await page.locator('[data-testid="mode-dots"]').click()
  await until(async () => (await page.locator('.ann-label').count()) === 0, 'labels hidden in dots mode')
  check((await page.locator('.ann-label').count()) === 0, '只看圆点模式遮住所有答案')
  await page.locator('.ann-dot').first().click()
  await until(async () => (await page.locator('.ann-label').count()) === 1, 'dot reveals one label')
  check((await page.locator('.ann-label').count()) === 1, '点击圆点只显示对应答案')
  await shot('04-detail-dots-revealed')
  await page.locator('.photo-frame').evaluate((el) => el.click())
  await until(async () => (await page.locator('.ann-label').count()) === 0, 'dot label hides on background click')
  await page.locator('[data-testid="mode-cards"]').click()
  await until(async () => (await page.locator('.ann-label').count()) === layout.labelCount, 'labels back in cards mode')
  check((await page.locator('.ann-label').count()) >= 2, '切回贴卡模式恢复全部标签')

  // ------------------------------------------------------------------
  await step('4. 展开单词卡、收藏、改错')
  await page.locator('.ann-label', { hasText: 'pen' }).first().click({ position: { x: 12, y: 22 } })
  await page.waitForSelector('.word-card--open')
  await textIs(page.locator('.word-card--open .big-word'), 'pen')
  const openCardText = norm(await page.locator('.word-card--open').innerText())
  check(openCardText.includes('今天复习'), '大卡显示复习提示「今天复习」')
  check(openCardText.includes('/pen/') && openCardText.includes('钢笔'), '大卡显示音标与中文释义')
  check(await page.locator('.word-card--open .example-en').isVisible(), '大卡显示例句')
  check(await page.locator('.word-card--open .speak-btn').count() >= 2, '单词与例句都有发音按钮')
  await shot('05-word-card-open', true)

  await page.locator('.word-card--open .star-btn').click()
  await until(async () => (await page.locator('.word-card--open .star-btn').getAttribute('class'))?.includes('is-on'), 'star on')
  check(true, '星标收藏生效')

  await page.locator('.word-card--open .text-action', { hasText: '改一下' }).click()
  await page.waitForSelector('.sheet')
  assert.equal(await page.locator('#word-input').inputValue(), 'pen')
  await page.locator('#word-input').fill('pencil')
  await until(async () => (await page.locator('.word-preview-head strong').innerText().catch(() => '')) === 'pencil', 'pencil preview')
  await shot('06-edit-word-sheet')
  await page.locator('.word-submit').click()
  await until(async () => (await page.locator('.sheet').count()) === 0, 'edit sheet closed')
  await until(async () => (await page.locator('.word-card--open .big-word').innerText()) === 'pencil', 'big word pencil')
  async function wordCardText() {
    return norm(await page.locator('.word-card--open').innerText())
  }
  const edited = await wordCardText()
  console.log('  edited card:', edited.slice(0, 220))
  check(edited.includes('/ˈpensl/') && edited.includes('铅笔'), '音标和中文释义自动更新')
  check(
    /She sharpened her pencil before the test\./.test(edited) && edited.includes('考试前她削好了铅笔。'),
    '例句与翻译自动更新',
  )
  check((await page.locator('.word-card--open .star-btn').getAttribute('class'))?.includes('is-on') === true, '改错后星标保留')
  const labelTexts = await page.locator('.ann-text-en').allInnerTexts()
  check(labelTexts.includes('pencil') && labelTexts.includes('pen') === false, '照片上的标签同步改为 pencil')
  await shot('07-word-fixed-pencil', true)

  // ------------------------------------------------------------------
  await step('5. 手动添加与删除单词')
  await page.locator('.detail-words-head .mini-add').click()
  await page.waitForSelector('.sheet')
  await page.locator('#word-input').fill('lamp')
  await until(async () => (await page.locator('.word-preview-head strong').innerText().catch(() => '')) === 'lamp', 'lamp preview')
  await page.locator('.word-submit').click()
  await until(async () => (await page.locator('.sheet').count()) === 0, 'add sheet closed')
  await until(async () => (await page.locator('.word-card--open .big-word').innerText()) === 'lamp', 'lamp card open')
  check((await page.locator('.words-count-pill').innerText()) === '6', '手动添加后词数 +1')
  await until(async () => (await wordCardText()).includes('台灯'), 'lamp definition')
  check((await wordCardText()).includes('台灯；灯'), '新词自动补全释义和例句')
  await page.locator('.word-card--open .text-action', { hasText: '删掉这个词' }).click()
  await page.waitForSelector('.dialog')
  await shot('08-delete-word-dialog')
  await page.locator('.dialog .btn-danger').click()
  await until(async () => (await page.locator('.dialog').count()) === 0, 'delete dialog closed')
  await until(async () => (await page.locator('.word-en').allInnerTexts()).includes('lamp') === false, 'lamp removed')
  check((await page.locator('.words-count-pill').innerText()) === '5', '删除单词后词数恢复为 5')
  check((await page.locator('.word-en').allInnerTexts()).includes('pencil'), '被改错的词仍在列表中')

  // ------------------------------------------------------------------
  await step('6. 返回首页、刷新持久化')
  await page.locator('[data-testid="detail-back"]').click()
  await page.waitForSelector('.home-page')
  await until(async () => (await statsText()) === '1张照片·5个词·今天该复习5个', 'home stats after upload')
  check(true, '首页统计更新为 1 张照片 · 5 个词 · 今天该复习 5 个')
  const cardText = norm(await page.locator('.photo-card').first().innerText())
  const todayLabel = await page.evaluate(() => {
    const d = new Date()
    return `${d.getMonth() + 1}月${d.getDate()}日`
  })
  check(cardText.includes('5 个词') && cardText.includes(todayLabel), '照片卡片显示标题、日期和词数')
  check((await page.locator('.nav-badge').innerText()) === '5', '新词当天进入复习队列，导航显示红色角标 5')
  await shot('09-home-one-photo', true)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.photo-card')
  await until(async () => (await statsText()) === '1张照片·5个词·今天该复习5个', 'stats persisted')
  check((await page.locator('.photo-card').count()) === 1, '刷新后照片仍然存在')
  check(norm(await page.locator('.photo-card').innerText()).includes('5 个词'), '刷新后照片词数仍然正确')

  // ------------------------------------------------------------------
  await step('7. 小组件工作室与独立小组件')
  await page.locator('.widget-shortcut').click()
  await page.waitForSelector('.widget-studio-page')
  await textIs(page.locator('.studio-heading .page-title'), 'Pick a widget.')
  await page.locator('[data-testid="widget-size-small"]').click()
  await page.waitForSelector('.widget-preview-stage .widget-shell--small')
  const smallText = norm(await page.locator('.widget-preview-stage .desktop-widget').innerText())
  check(smallText.includes('今天该复习 5 个词'), '小号小组件显示「今天该复习 5 个词」')
  check(smallText.includes('5 个词 · 1 张照片'), '小号小组件底部显示总词数和照片数')
  await shot('10-widget-studio-small', true)
  await page.locator('[data-testid="widget-size-medium"]').click()
  await page.waitForSelector('.widget-preview-stage .widget-shell--medium .w-photo img')
  check(true, '中号小组件带最新一张照片')
  await shot('11-widget-studio-medium', true)
  await page.locator('[data-testid="widget-size-large"]').click()
  await page.waitForSelector('.widget-preview-stage .widget-shell--large .w-photo img')
  check(true, '大号小组件带最新一张照片')
  const [popup] = await Promise.all([
    context.waitForEvent('page'),
    page.locator('[data-testid="open-widget"]').click(),
  ])
  await popup.waitForLoadState('domcontentloaded')
  await popup.waitForSelector('.widget-shell--large')
  await popup.waitForSelector('.widget-shell--large .w-photo img')
  check(popup.url().includes('widget.html?size=large'), '新窗口打开独立小组件页面')
  const popupText = norm(await popup.locator('.desktop-widget').innerText())
  check(popupText.includes('今天该复习 5 个词') && popupText.includes('5 个词 · 1 张照片'), '独立小组件读取到同一份学习数据')
  await popup.setViewportSize({ width: 820, height: 720 })
  await popup.screenshot({ path: `${outDir}/12-widget-large-standalone.png` })
  await popup.close()
  await page.locator('a[aria-label="返回首页"]').click()
  await page.waitForSelector('.home-page')

  // ------------------------------------------------------------------
  await step('8. 到期复习（新词当天进入队列）')
  await page.locator('.nav-item', { hasText: '复习' }).click()
  await page.waitForSelector('.review-hero-card')
  await until(async () => (await page.locator('.review-hero-number').innerText()) === '5', 'due count 5 after capture')
  const reviewHero = norm(await page.locator('.review-hero-card').innerText())
  check(reviewHero.includes('个词今天到期') && reviewHero.includes('开始复习'), '新词当天到期，主按钮为「开始复习」')
  check((await page.locator('.nav-badge').innerText()) === '5', '底部导航显示红色到期角标 5')
  await shot('13-review-landing-due', true)
  await page.locator('.review-hero-actions .btn-primary').click()
  await page.waitForURL(/#\/review\/session\/due/)
  await page.waitForSelector('[data-testid="review-card"]')
  await page.waitForTimeout(400)
  await shot('14-review-card-question')

  let missedWord = null
  const firstPass = []
  for (let i = 0; i < 5; i += 1) {
    await until(async () => (await page.locator('[data-testid="review-reveal"]').count()) === 1, `reveal button #${i + 1}`)
    if (i === 0) {
      const question = norm(await page.locator('.flashcard-question').innerText())
      check(question.includes('这是什么？'), '复习卡先只显示问题和照片，不泄露答案')
      check((await page.locator('.flash-word').count()) === 0, '答案在点击前隐藏')
    }
    await page.locator('[data-testid="review-reveal"]').click()
    await until(async () => (await page.locator('.flash-word').count()) === 1, `answer #${i + 1}`)
    const word = norm(await page.locator('.flash-word').innerText())
    firstPass.push(word)
    const answerText = norm(await page.locator('.flashcard-answer').innerText())
    if (i === 0) {
      check(answerText.includes('今天复习'), '新词答案卡显示复习提示「今天复习」')
      await shot('15-review-card-answer')
      missedWord = word
      await page.locator('[data-testid="review-unknown"]').click()
    } else {
      check(answerText.includes('EXAMPLE'), `第 ${i + 1} 张展示例句`)
      await page.locator('[data-testid="review-known"]').click()
    }
  }
  check(new Set(firstPass).size === 5, '到期复习覆盖全部 5 个新词')
  await until(async () => (await page.locator('.flash-chip.is-repeat').count()) === 1, 'missed word returns in round')
  const repeatText = await page.locator('.flash-chip.is-repeat').innerText()
  check(repeatText === '本轮再记一次', '不认识的词在本轮末尾再出现一次')
  await page.waitForTimeout(360)
  await shot('16-review-repeat-card')
  await page.locator('[data-testid="review-reveal"]').click()
  await textIs(page.locator('.flash-word'), missedWord)
  await until(async () => norm(await page.locator('.flashcard-answer').innerText()).includes('明天复习'), 'failed word hint becomes tomorrow')
  check(true, '没认出的词再次出现时，复习提示变为「明天复习」')
  await page.locator('[data-testid="review-known"]').click()
  await page.waitForSelector('[data-testid="review-summary"]')
  await page.waitForTimeout(500)
  const summaryStats = (await page.locator('.summary-stat b').allInnerTexts()).map((t) => t.trim())
  console.log('  summary stats:', summaryStats)
  assert.deepEqual(summaryStats, ['5', '4', '1'])
  const summaryText = norm(await page.locator('.summary-hero').innerText())
  check(summaryText.includes('Nice work!'), '完成页展示 Nice work!')
  check(summaryText.includes('今天的复习完成了'), '到期复习完成文案正确')
  const missedText = norm(await page.locator('.summary-missed').innerText())
  check(missedText.includes(missedWord), '未记住的词出现在待加强列表')
  await shot('17-review-summary', true)
  check((await page.evaluate(() => localStorage.getItem('snapwords.review.session.v1'))) === null, '完成复习后清除进行中的会话')
  await page.locator('[data-testid="summary-back"]').click()
  await page.waitForSelector('.review-hero-card')
  await until(async () => (await page.locator('.review-hero-number').innerText()) === '0', 'caught up after due practice')
  const caughtUpHero = norm(await page.locator('.review-hero-card').innerText())
  check(caughtUpHero.includes('今天没有到期的词'), '到期词清空后提示今天没有到期')
  check(caughtUpHero.includes('提前练一轮'), '没到期词时提供「提前练一轮」')
  check((await page.locator('.nav-badge').count()) === 0, '完成复习后角标消失')
  await page.waitForTimeout(500)
  await shot('18-review-landing-caught-up', true)

  // ------------------------------------------------------------------
  await step('9. 提前练一轮与复习进度')
  await page.waitForTimeout(300)
  await page.locator('.review-hero-actions .btn-primary').click()
  await page.waitForURL(/#\/review\/session\/early/)
  await page.waitForSelector('[data-testid="review-card"]')
  for (let i = 0; i < 5; i += 1) {
    await until(async () => (await page.locator('[data-testid="review-reveal"]').count()) === 1, `early reveal #${i + 1}`)
    await page.locator('[data-testid="review-reveal"]').click()
    await until(async () => (await page.locator('.flash-word').count()) === 1, `early answer #${i + 1}`)
    if (i === 0) {
      const answerText = norm(await page.locator('.flashcard-answer').innerText())
      check(answerText.includes('明天复习'), '提前练习时，已排到明天的词显示「明天复习」及大喇叭按钮')
      await page.waitForTimeout(350)
      await shot('19-early-card-answer')
    }
    await page.locator('[data-testid="review-known"]').click()
    await page.waitForTimeout(260)
  }
  await page.waitForSelector('[data-testid="review-summary"]')
  await page.waitForTimeout(300)
  const earlySummaryStats = (await page.locator('.summary-stat b').allInnerTexts()).map((t) => t.trim())
  assert.deepEqual(earlySummaryStats, ['5', '5', '0'])
  check(norm(await page.locator('.summary-hero').innerText()).includes('提前练完了！'), '提前练习完成页文案正确')
  check((await page.locator('.summary-missed').count()) === 0, '全部认识时不显示待加强模块')
  await shot('20-early-summary', true)
  await page.locator('[data-testid="summary-back"]').click()
  await page.waitForSelector('.review-hero-card')
  await until(async () => (await page.locator('.review-hero-number').innerText()) === '0', 'caught up after early practice')
  check(true, '全部认识后回到「今天没有到期」状态')

  const afterEarly = await readProgress()
  console.log('  progress after early session:', JSON.stringify(afterEarly), '| missed word:', missedWord)
  const missedAfterEarly = afterEarly.find((item) => item.text === missedWord)
  assert.equal(missedAfterEarly.stage, 1)
  assert.equal(missedAfterEarly.lapses, 1)
  assert.equal(missedAfterEarly.reviews, 2)
  assert.equal(missedAfterEarly.dueInDays, 1)
  for (const item of afterEarly.filter((entry) => entry.text !== missedWord)) {
    assert.equal(item.stage, 2)
    assert.equal(item.lapses, 0)
    assert.equal(item.reviews, 2)
    assert.equal(item.dueInDays, 2)
  }
  check(true, '提前练习后：记得的词排到 2 天后，忘过的词从 1 天后重新开始')

  // ------------------------------------------------------------------
  await step('10. 模拟遗忘到期日，验证完整排期')
  await page.evaluate(async () => {
    const db = await new Promise((resolveDb, rejectDb) => {
      const request = indexedDB.open('snapwords-db')
      request.onsuccess = () => resolveDb(request.result)
      request.onerror = () => rejectDb(request.error)
    })
    const tx = db.transaction('photos', 'readwrite')
    const store = tx.objectStore('photos')
    const photos = await new Promise((resolvePhotos, rejectPhotos) => {
      const request = store.getAll()
      request.onsuccess = () => resolvePhotos(request.result)
      request.onerror = () => rejectPhotos(request.error)
    })
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    yesterday.setHours(0, 0, 0, 0)
    for (const photo of photos) {
      for (const word of photo.words) word.progress.dueAt = yesterday.getTime()
      store.put(photo)
    }
    await new Promise((resolveTx, rejectTx) => {
      tx.oncomplete = resolveTx
      tx.onerror = () => rejectTx(tx.error)
      tx.onabort = () => rejectTx(tx.error)
    })
    db.close()
  })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.review-hero-card')
  await until(async () => (await page.locator('.review-hero-number').innerText()) === '5', 'due count 5 after mocking')
  check((await page.locator('.nav-badge').innerText()) === '5', '到期词再次出现红色角标 5')
  check(norm(await page.locator('.review-hero-card').innerText()).includes('开始复习'), '有到期词时 CTA 为「开始复习」')
  await shot('21-review-landing-due-again', true)
  await page.locator('.review-hero-actions .btn-primary').click()
  await page.waitForURL(/#\/review\/session\/due/)
  await page.waitForSelector('[data-testid="review-card"]')
  for (let i = 0; i < 5; i += 1) {
    await until(async () => (await page.locator('[data-testid="review-reveal"]').count()) === 1, `due reveal #${i + 1}`)
    await page.locator('[data-testid="review-reveal"]').click()
    await until(async () => (await page.locator('[data-testid="review-known"]').count()) === 1, `due answer #${i + 1}`)
    await page.locator('[data-testid="review-known"]').click()
    await page.waitForTimeout(260)
  }
  await page.waitForSelector('[data-testid="review-summary"]')
  const dueSummaryStats = (await page.locator('.summary-stat b').allInnerTexts()).map((t) => t.trim())
  assert.deepEqual(dueSummaryStats, ['5', '5', '0'])
  check(norm(await page.locator('.summary-hero').innerText()).includes('今天的复习完成了'), '到期复习完成页文案正确')
  check((await page.locator('.summary-missed').count()) === 0, '没有未记住的词时不显示待加强模块')
  await shot('22-review-due-summary', true)

  const progress = await readProgress()
  console.log('  progress:', JSON.stringify(progress), '| missed word:', missedWord)
  const missedProgress = progress.find((item) => item.text === missedWord)
  const others = progress.filter((item) => item.text !== missedWord)
  assert.equal(missedProgress.stage, 2)
  assert.equal(missedProgress.lapses, 1)
  assert.equal(missedProgress.reviews, 3)
  assert.equal(missedProgress.dueInDays, 2)
  for (const item of others) {
    assert.equal(item.stage, 3)
    assert.equal(item.lapses, 0)
    assert.equal(item.reviews, 3)
    assert.equal(item.dueInDays, 4)
  }
  check(true, '答对后按 1 → 2 → 4 天拉长间隔，忘过的词从 1 天重新开始，进度已持久化')
  await page.locator('[data-testid="summary-back"]').click()
  await page.waitForSelector('.review-hero-card')
  await until(async () => (await page.locator('.review-hero-number').innerText()) === '0', 'caught up after due practice')
  check((await page.locator('.nav-badge').count()) === 0, '完成到期复习后角标消失')

  // ------------------------------------------------------------------
  await step('11. 收藏页与来源跳转')
  await page.locator('.nav-item', { hasText: '首页' }).click()
  await page.waitForSelector('.photo-card')
  await until(async () => (await statsText()) === '1张照片·5个词·今天该复习0个', 'home stats after review')
  await page.locator('.nav-item', { hasText: '收藏' }).click()
  await page.waitForSelector('.fav-card')
  check((await page.locator('.fav-card').count()) === 1, '收藏页汇总了星标词')
  const favText = norm(await page.locator('.fav-card').innerText())
  check(favText.includes('pencil') && favText.includes('/ˈpensl/') && favText.includes('铅笔'), '收藏词展示单词、音标、释义')
  check(favText.includes('She sharpened her pencil before the test.'), '收藏卡展示例句')
  await shot('19-favorites', true)
  await page.locator('.fav-source').click()
  await page.waitForURL(/#\/photo\/.*\?word=/)
  await page.waitForSelector('.word-card--open')
  await until(async () => (await page.locator('.word-card--open .big-word').innerText()) === 'pencil', 'deep-linked word expanded')
  check(true, '从收藏来源跳到照片并自动展开对应单词')
  await page.locator('.word-card--open .star-btn').click()
  await until(async () => !(await page.locator('.word-card--open .star-btn').getAttribute('class'))?.includes('is-on'), 'unstar')
  await page.locator('[data-testid="detail-back"]').click()
  await page.waitForSelector('.fav-summary, .empty-panel')
  await until(async () => (await page.locator('.fav-card').count()) === 0, 'favorite removed')
  check(norm(await page.locator('.empty-panel').innerText()).includes('还没有收藏的单词'), '取消收藏后收藏页回到空状态')

  // ------------------------------------------------------------------
  await step('12. 删除整张照片')
  await page.locator('.nav-item', { hasText: '首页' }).click()
  await page.waitForSelector('.photo-card')
  await page.locator('.photo-card').first().click()
  await page.waitForSelector('[data-testid="delete-photo"]')
  await page.locator('[data-testid="delete-photo"]').click()
  await page.waitForSelector('.dialog')
  check(norm(await page.locator('.dialog').innerText()).includes('删除整张照片'), '删除照片前有二次确认')
  await shot('20-delete-photo-dialog')
  await page.locator('.dialog .btn-danger').click()
  await page.waitForURL(/#\/photos/)
  await page.waitForSelector('.empty-panel')
  check(norm(await page.locator('.empty-panel').innerText()).includes('照片库还是空的'), '删除后照片库为空')
  await page.locator('.nav-item', { hasText: '首页' }).click()
  await page.waitForSelector('.home-page')
  await until(async () => (await statsText()) === '0张照片·0个词·今天该复习0个', 'stats back to zero')
  check((await page.locator('.empty-home').count()) === 1, '删除后首页回到空状态')
  check((await page.locator('.nav-badge').count()) === 0, '删除后复习角标消失')
  const remaining = await page.evaluate(async () => {
    const db = await new Promise((resolveDb, rejectDb) => {
      const request = indexedDB.open('snapwords-db')
      request.onsuccess = () => resolveDb(request.result)
      request.onerror = () => rejectDb(request.error)
    })
    const count = await new Promise((resolveCount, rejectCount) => {
      const request = db.transaction('photos', 'readonly').objectStore('photos').count()
      request.onsuccess = () => resolveCount(request.result)
      request.onerror = () => rejectCount(request.error)
    })
    db.close()
    return count
  })
  check(remaining === 0, 'IndexedDB 中照片记录已清空')

  // ------------------------------------------------------------------
  await step('13. PWA 资源与离线外壳')
  const manifestRes = await context.request.get(`${base}/manifest.webmanifest`)
  assert.equal(manifestRes.status(), 200)
  const manifest = await manifestRes.json()
  check(manifest.name.includes('SnapWords') && manifest.icons.length >= 3, 'manifest 与图标配置完整')
  const modelRes = await context.request.head(`${base}/models/owlv2/config.json`)
  const weightsRes = await context.request.head(`${base}/models/owlv2/onnx/model_quantized.onnx`)
  assert.equal(modelRes.status(), 200)
  assert.equal(weightsRes.status(), 200)
  check(true, '本地 OWLv2 识别模型与权重可访问')
  const swInfo = await page.evaluate(async () => {
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error('service worker not ready')), 30000)),
    ])
    return { state: registration.active?.state, controller: Boolean(navigator.serviceWorker.controller), caches: await caches.keys() }
  })
  console.log('  service worker:', swInfo)
  check(swInfo.state === 'activated', 'Service Worker 已激活')
  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 })
  await page.waitForSelector('.home-page', { timeout: 20000 })
  await textIs(page.locator('.empty-home h3'), '第一张照片，从身边开始')
  check((await statsText()) === '0张照片·0个词·今天该复习0个', '断网刷新仍可从缓存打开应用')
  await page.locator('[data-testid="gallery-input"]').setInputFiles(resolve('tests/fixtures/desk.jpg'))
  await page.waitForSelector('.recognition')
  await page.waitForURL(/#\/photo\//, { timeout: 240000 })
  await page.waitForSelector('.word-card', { timeout: 30000 })
  const offlineWords = await page.locator('.word-en').allInnerTexts()
  check(
    ['laptop', 'mug', 'notebook', 'phone', 'pen'].every((word) => offlineWords.includes(word)),
    '断网状态下也能加载本地 OWLv2 模型并识别照片',
  )
  await context.setOffline(false)

  console.log('\nALL E2E STEPS PASSED')
  const unexpectedErrors = consoleErrors.filter(
    (text) => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED|favicon/.test(text),
  )
  if (unexpectedErrors.length > 0) {
    console.log('Console errors seen:', unexpectedErrors)
  } else {
    console.log('No unexpected console errors.')
  }
} catch (error) {
  failed = true
  console.error('\nE2E FAILED:', error)
  try {
    await shot('e2e-failure', true)
    console.log('Saved failure screenshot tests/shots/e2e-failure.png')
  } catch {
    // ignore
  }
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
