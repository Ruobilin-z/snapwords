/**
 * 英文发音：
 * 1. 设备有英文系统语音时，优先使用 Web Speech API（离线可用）。
 * 2. 没有英文语音时，优先播放在线英语发音（百度 TTS，失败后尝试有道），
 *    避免出现“按钮在播放、实际没有声音”的情况。
 * 3. 离线或在线发音不可用时，退回系统默认语音（即使不是英文语音也能发声）。
 */

/** 在线发音依次尝试的来源；只发送要朗读的文本，不发送照片 */
const ONLINE_SOURCES: Array<{
  buildUrl: (encodedText: string) => string
  referrerPolicy: ReferrerPolicy
}> = [
  {
    // 百度 TTS 会拒绝带站外 Referer 的请求，必须不带 Referer
    referrerPolicy: 'no-referrer',
    buildUrl: (encodedText) => `https://fanyi.baidu.com/gettts?lan=en&text=${encodedText}&spd=3&source=web`,
  },
  {
    // 有道 TTS 需要带来源站点，否则可能返回空内容
    referrerPolicy: 'origin',
    buildUrl: (encodedText) => `https://dict.youdao.com/dictvoice?audio=${encodedText}&type=2`,
  },
]

const ONLINE_TIMEOUT_MS = 2600
const SPEECH_START_TIMEOUT_MS = 2800

let cachedVoices: SpeechSynthesisVoice[] = []

function speechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return []
  try {
    const voices = window.speechSynthesis.getVoices()
    if (voices.length) cachedVoices = voices
  } catch {
    // 忽略：部分浏览器在语音引擎未就绪时会抛错
  }
  return cachedVoices
}

if (typeof window !== 'undefined' && speechSupported()) {
  refreshVoices()
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices)
}

function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const english = voices.filter((voice) => /^en(?:[-_]|$)/i.test(voice.lang))
  if (!english.length) return null
  const preferred = [
    /Samantha/i,
    /Google US English/i,
    /Microsoft (Aria|Jenny|Guy|Zira|David)/i,
    /Alex/i,
  ]
  for (const pattern of preferred) {
    const match = english.find((voice) => pattern.test(voice.name))
    if (match) return match
  }
  return english.find((voice) => /^en[-_]US/i.test(voice.lang)) ?? english[0]
}

function pickAnyVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null
  const language = (typeof navigator !== 'undefined' ? navigator.language : '').toLowerCase()
  return (
    voices.find((voice) => voice.default) ??
    voices.find((voice) => voice.lang.toLowerCase() === language) ??
    voices.find((voice) => voice.localService) ??
    voices[0]
  )
}

function safeCancelSpeech(): void {
  if (!speechSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // 忽略
  }
}

export interface SpeakHandlers {
  onStart?: () => void
  onEnd?: () => void
  /** 不影响播放的提示（例如只能使用默认语音） */
  onNotice?: (message: string) => void
  /** 所有发音方式都失败 */
  onError?: (message: string) => void
}

interface SpeakSession {
  text: string
  handlers: SpeakHandlers
  finished: boolean
  audio: HTMLAudioElement | null
  usingSpeech: boolean
}

let activeSession: SpeakSession | null = null

function stopAudio(session: SpeakSession): void {
  const audio = session.audio
  if (!audio) return
  session.audio = null
  audio.onplaying = null
  audio.onended = null
  audio.onerror = null
  try {
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  } catch {
    // 忽略
  }
}

/** 停止当前发音（点击下一个词时会自动调用） */
function stopCurrent(): void {
  const session = activeSession
  if (!session) return
  activeSession = null
  session.finished = true
  const usingSpeech = session.usingSpeech
  session.usingSpeech = false
  stopAudio(session)
  if (usingSpeech) safeCancelSpeech()
  session.handlers.onEnd?.()
}

function finishSession(session: SpeakSession, outcome: { notice?: string; error?: string } = {}): void {
  if (session.finished) return
  session.finished = true
  if (activeSession === session) activeSession = null
  if (session.usingSpeech) {
    session.usingSpeech = false
    safeCancelSpeech()
  }
  stopAudio(session)
  session.handlers.onEnd?.()
  if (outcome.notice) session.handlers.onNotice?.(outcome.notice)
  if (outcome.error) session.handlers.onError?.(outcome.error)
}

function playOnlineAttempt(
  session: SpeakSession,
  source: (typeof ONLINE_SOURCES)[number],
  url: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (session.finished) {
      resolve(false)
      return
    }
    let audio: HTMLAudioElement
    try {
      // 先设置策略再赋 src，确保第一次请求就携带正确的 Referer 规则
      audio = new Audio()
      audio.preload = 'auto'
      audio.setAttribute('referrerpolicy', source.referrerPolicy)
      audio.src = url
    } catch {
      resolve(false)
      return
    }
    session.audio = audio
    let settled = false
    let timer = 0

    const cleanup = () => {
      window.clearTimeout(timer)
      audio.onplaying = null
      audio.onended = null
      audio.onerror = null
      if (session.audio === audio) session.audio = null
      try {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      } catch {
        // 忽略
      }
    }

    const failed = () => {
      if (settled) return
      settled = true
      cleanup()
      resolve(false)
    }

    const started = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      audio.onplaying = null
      if (session.finished) {
        cleanup()
        resolve(false)
        return
      }
      session.handlers.onStart?.()
      resolve(true)
    }

    audio.onplaying = started
    audio.onerror = () => {
      if (!settled) {
        failed()
        return
      }
      if (session.finished) return
      cleanup()
      finishSession(session)
    }
    audio.onended = () => {
      if (session.finished) {
        resolve(false)
        return
      }
      cleanup()
      finishSession(session)
    }
    timer = window.setTimeout(failed, ONLINE_TIMEOUT_MS)

    try {
      void audio.play().then(started).catch(failed)
    } catch {
      failed()
    }
  })
}

async function tryOnlineAudio(session: SpeakSession): Promise<boolean> {
  if (typeof Audio === 'undefined') return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  const encodedText = encodeURIComponent(session.text)
  for (const source of ONLINE_SOURCES) {
    if (session.finished) return false
    if (await playOnlineAttempt(session, source, source.buildUrl(encodedText))) return true
  }
  return false
}

type SpeechAttemptResult = 'ended' | 'failed' | 'cancelled'

function speakOnce(session: SpeakSession, voice: SpeechSynthesisVoice | null): Promise<SpeechAttemptResult> {
  return new Promise((resolve) => {
    if (session.finished) {
      resolve('cancelled')
      return
    }
    if (!speechSupported()) {
      resolve('failed')
      return
    }
    let utterance: SpeechSynthesisUtterance
    try {
      utterance = new SpeechSynthesisUtterance(session.text)
    } catch {
      resolve('failed')
      return
    }
    if (voice) {
      utterance.voice = voice
      utterance.lang = voice.lang
    } else {
      utterance.lang = 'en-US'
    }
    utterance.rate = 0.9
    utterance.pitch = 1

    const synth = window.speechSynthesis
    session.usingSpeech = true
    let settled = false
    let startTimer = 0
    let endTimer = 0

    const clearTimers = () => {
      window.clearTimeout(startTimer)
      window.clearTimeout(endTimer)
    }
    const settle = (result: SpeechAttemptResult) => {
      if (settled) return
      settled = true
      clearTimers()
      resolve(result)
    }
    const fail = () => {
      if (settled) return
      if (session.finished) {
        settle('cancelled')
        return
      }
      settled = true
      clearTimers()
      session.usingSpeech = false
      safeCancelSpeech()
      resolve('failed')
    }

    utterance.onstart = () => {
      if (settled || session.finished) return
      window.clearTimeout(startTimer)
      session.handlers.onStart?.()
      // 部分浏览器不派发 onend，避免按钮一直保持播放中
      endTimer = window.setTimeout(() => {
        if (settled || session.finished) return
        settled = true
        clearTimers()
        session.usingSpeech = false
        safeCancelSpeech()
        finishSession(session)
        resolve('ended')
      }, Math.max(12000, 3000 + session.text.length * 100))
    }
    utterance.onend = () => {
      if (settled) return
      if (session.finished) {
        settle('cancelled')
        return
      }
      session.usingSpeech = false
      settle('ended')
      finishSession(session)
    }
    utterance.onerror = fail
    startTimer = window.setTimeout(fail, SPEECH_START_TIMEOUT_MS)

    try {
      if (synth.speaking || synth.pending) synth.cancel()
      synth.speak(utterance)
    } catch {
      fail()
    }
  })
}

async function runSpeech(session: SpeakSession): Promise<void> {
  try {
    const voices = refreshVoices()
    const english = pickEnglishVoice(voices)

    // 有英文系统语音时先走离线朗读
    if (english) {
      const result = await speakOnce(session, english)
      if (session.finished || result === 'ended' || result === 'cancelled') return
    }
    if (session.finished) return

    // 没有英文语音，或英文语音启动失败：用在线英语发音
    if (await tryOnlineAudio(session)) return
    if (session.finished) return

    // 离线 / 在线发音不可用：退回任意系统语音，至少保证有声音
    if (speechSupported()) {
      const latest = refreshVoices()
      const fallback = pickAnyVoice(latest)
      if (fallback && (!english || fallback.name !== english.name)) {
        if (!english) {
          session.handlers.onNotice?.(
            '没有检测到英文系统语音，已用默认语音朗读；安装英语语音包可以获得更标准的发音。',
          )
        }
        const result = await speakOnce(session, fallback)
        if (session.finished || result === 'ended' || result === 'cancelled') return
      } else if (!english && !fallback) {
        const result = await speakOnce(session, null)
        if (session.finished || result === 'ended' || result === 'cancelled') return
      }
    }
    if (session.finished) return

    finishSession(session, {
      error: '发音播放失败，请检查网络连接和系统音量，或在系统设置中安装英语语音包后再试。',
    })
  } catch {
    if (!session.finished) {
      finishSession(session, { error: '发音播放失败，请稍后再试。' })
    }
  }
}

/**
 * 播放英文发音。
 * 返回 true 表示已经开始尝试某个发音源；最终是否成功通过 onStart / onError 通知。
 */
export function speak(text: string, handlers: SpeakHandlers = {}): boolean {
  const value = text.trim()
  if (!value) return false
  if (!speechSupported() && typeof Audio === 'undefined') return false

  stopCurrent()
  const session: SpeakSession = {
    text: value,
    handlers,
    finished: false,
    audio: null,
    usingSpeech: false,
  }
  activeSession = session
  void runSpeech(session)
  return true
}

export function stopSpeaking(): void {
  stopCurrent()
  safeCancelSpeech()
}
