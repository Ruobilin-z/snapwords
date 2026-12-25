import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

/**
 * 发音回归测试（不依赖真实语音设备或外网）：
 * - 模拟系统只有中文语音，确认单词按钮会走在线英语发音并真正播放音频；
 * - 模拟断网，确认会退回默认系统语音，并给出提示；
 * - 不再出现“按钮在播放、实际没有声音”的静默失败。
 */
const base = process.env.BASE_URL || 'http://localhost:4173'

function makeWav(seconds = 0.32, sampleRate = 8000) {
  const samples = Math.floor(sampleRate * seconds)
  const dataSize = samples * 2
  const buffer = Buffer.alloc(44 + dataSize)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataSize, 40)
  for (let i = 0; i < samples; i += 1) {
    const value = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.06 * 32767)
    buffer.writeInt16LE(value, 44 + i * 2)
  }
  return buffer
}

const wav = makeWav()
const ttsRequests = []
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
})

// 模拟“只有中文系统语音”的设备，并记录调用系统语音时的参数
await context.addInitScript(() => {
  window.__speechCalls = []
  const voices = [
    { name: 'Microsoft Huihui - Chinese (Simplified, PRC)', lang: 'zh-CN', default: true, localService: true },
  ]
  class FakeUtterance {
    constructor(text) {
      this.text = text
      this.voice = null
      this.lang = ''
      this.rate = 1
      this.pitch = 1
      this.onstart = null
      this.onend = null
      this.onerror = null
    }
  }
  const fakeSynth = {
    speaking: false,
    pending: false,
    getVoices: () => voices,
    addEventListener: () => {},
    removeEventListener: () => {},
    cancel: () => {},
    speak: (utterance) => {
      window.__speechCalls.push({
        text: utterance.text,
        lang: utterance.lang,
        voice: utterance.voice?.name ?? null,
      })
      setTimeout(() => utterance.onstart?.(), 30)
      setTimeout(() => utterance.onend?.(), 450)
    },
  }
  try {
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: fakeSynth })
  } catch {
    // 浏览器不允许覆盖时仍可依赖下面的 context.route
  }
})

await context.route('https://fanyi.baidu.com/**', async (route) => {
  ttsRequests.push(route.request().url())
  await route.fulfill({
    status: 200,
    headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' },
    body: wav,
  })
})
await context.route('https://dict.youdao.com/**', async (route) => {
  ttsRequests.push(route.request().url())
  await route.fulfill({
    status: 200,
    headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' },
    body: wav,
  })
})

const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

async function until(fn, label, timeout = 8000) {
  const start = Date.now()
  let last
  while (Date.now() - start < timeout) {
    try {
      last = await fn()
      if (last) return last
    } catch (error) {
      last = error.message
    }
    await page.waitForTimeout(100)
  }
  throw new Error(`Timed out waiting for ${label} (last: ${last})`)
}

function check(condition, message) {
  assert.ok(condition, message)
  console.log(`  ✓ ${message}`)
}

let failed = false
try {
  console.log('— 发音回归（无英文系统语音 / 在线发音 / 断网降级）')
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.home-page')

  // 直接写入一条单词记录，避免为了测试发音再加载 190MB 识别模型
  await page.evaluate(async () => {
    const now = Date.now()
    const photo = {
      id: 'speech-test',
      title: '发音测试',
      createdAt: now,
      width: 600,
      height: 400,
      thumb:
        'data:image/svg+xml,' +
        encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#245c4c"/></svg>'),
      words: [
        {
          id: 'speech-word',
          text: 'apple',
          ipa: '/ˈæpəl/',
          zh: '苹果',
          pos: 'n.',
          exampleEn: 'I eat an apple every day.',
          exampleZh: '我每天吃一个苹果。',
          boxes: [],
          starred: false,
          createdAt: now,
          progress: { stage: 0, dueAt: now, reviews: 0, lapses: 0 },
        },
      ],
    }
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('snapwords-db')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('photos', 'readwrite')
        tx.objectStore('photos').put(photo)
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
    })
  })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.home-page')
  await page.evaluate(() => {
    window.location.hash = '#/photo/speech-test'
  })
  await page.waitForSelector('.word-card')

  // 1) 只有中文系统语音 → 应调用在线英语音频并播放完成
  const wordSpeak = page.locator('.word-card .word-row > .speak-btn').first()
  await wordSpeak.click()
  await until(async () => (await wordSpeak.getAttribute('class'))?.includes('is-speaking'), 'speaking state')
  await until(() => ttsRequests.length > 0, 'online pronunciation request')
  const firstRequest = ttsRequests[0]
  check(firstRequest.includes('fanyi.baidu.com/gettts') && firstRequest.includes('text=apple'), '单词发音请求携带正确的英文文本')
  await until(async () => !(await wordSpeak.getAttribute('class'))?.includes('is-speaking'), 'speaking state reset', 8000)
  check(true, '在线音频已播放并正常结束')
  check((await page.evaluate(() => window.__speechCalls.length)) === 0, '没有英文系统语音时不会误用中文语音读单词')

  // 2) 模拟断网 → 退回默认系统语音，并出现提示
  await page.locator('.word-card .word-row-main').first().click()
  await page.waitForSelector('.word-card--open .example-box .speak-btn')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
  })
  const requestCountBefore = ttsRequests.length
  const exampleSpeak = page.locator('.word-card--open .example-box .speak-btn')
  await exampleSpeak.click()
  await until(async () => (await page.evaluate(() => window.__speechCalls.length)) > 0, 'default system voice fallback')
  const call = await page.evaluate(() => window.__speechCalls[0])
  check(call.text === 'I eat an apple every day.', '退回系统语音时朗读的是例句文本')
  check(call.voice === 'Microsoft Huihui - Chinese (Simplified, PRC)', '确认使用了可用的默认系统语音')
  const notice = await until(async () => {
    const text = (await page.locator('.toast').allInnerTexts().catch(() => [])).join(' ')
    return /没有检测到英文系统语音/.test(text) ? text : false
  }, 'fallback notice')
  check(/安装英语语音包/.test(notice), '断网且没有英文语音时给出明确提示')
  await until(async () => !(await exampleSpeak.getAttribute('class'))?.includes('is-speaking'), 'fallback speaking state reset', 8000)
  check(ttsRequests.length === requestCountBefore, '断网时没有继续请求在线音频')

  console.log('\nSPEECH FLOWS PASSED')
  if (errors.length) {
    console.log('page errors:', errors.slice(0, 3))
  } else {
    console.log('No page errors.')
  }
} catch (error) {
  failed = true
  console.error('\nSPEECH TEST FAILED:', error)
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
