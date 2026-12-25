import { LEXICON } from '../data/lexicon'
import type { Box, LexiconEntry, WordEntry, WordInfo, WordProgress } from '../types'

const DAY_MS = 86_400_000

/**
 * 艾宾浩斯复习间隔（天）。
 * 新词当天就进入复习队列；答对后下一次间隔依次为 1、2、4、7、15、30、60 天，
 * 答错则本轮再出现一次，并把下一次排在明天。
 */
export const REVIEW_INTERVALS = [1, 2, 4, 7, 15, 30, 60] as const
/** stage 0 表示新词或刚遗忘、等待当天/次日复习；1–7 对应 1–60 天的间隔 */
export const MAX_REVIEW_STAGE = REVIEW_INTERVALS.length

const POS_ZH: Record<string, string> = {
  'n.': '名词',
  'v.': '动词',
  'adj.': '形容词',
  'adv.': '副词',
  'pron.': '代词',
  'prep.': '介词',
  'conj.': '连词',
  'interj.': '感叹词',
  'det.': '限定词',
  'num.': '数词',
  'phr.': '短语',
}

const POS_API_MAP: Record<string, string> = {
  noun: 'n.',
  verb: 'v.',
  adjective: 'adj.',
  adverb: 'adv.',
  pronoun: 'pron.',
  preposition: 'prep.',
  conjunction: 'conj.',
  interjection: 'interj.',
  exclamation: 'interj.',
  determiner: 'det.',
  numeral: 'num.',
}

export function normalizeWord(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[^a-z]+|[^a-z]+$/g, '')
}

export function posZh(pos: string): string {
  return POS_ZH[pos] ?? '单词'
}

export function primaryZh(zh: string): string {
  return zh.split(/[；;]/)[0]?.trim() || zh
}

/* ------------------------------------------------------------------ */
/* 词库查询                                                             */
/* ------------------------------------------------------------------ */

const directIndex = new Map<string, LexiconEntry>()
const aliasIndex = new Map<string, LexiconEntry>()

for (const entry of LEXICON) {
  directIndex.set(normalizeWord(entry.word), entry)
  for (const alias of entry.aliases ?? []) {
    const key = normalizeWord(alias)
    if (!aliasIndex.has(key)) aliasIndex.set(key, entry)
  }
}

function toWordInfo(entry: LexiconEntry): WordInfo {
  return {
    word: entry.word,
    ipa: entry.ipa,
    zh: entry.zh,
    pos: entry.pos,
    exampleEn: entry.exampleEn,
    exampleZh: entry.exampleZh,
  }
}

const STARTER_SUGGESTIONS = [
  'mug',
  'glass',
  'bottle',
  'bowl',
  'plate',
  'lamp',
  'desk',
  'chair',
  'plant',
  'book',
  'laptop',
  'phone',
]

/** 编辑/添加单词时的本地联想，帮助用户快速选到正确的词 */
export function searchLocalWords(query: string, limit = 6): WordInfo[] {
  const q = normalizeWord(query)
  if (!q) {
    return STARTER_SUGGESTIONS.map((key) => directIndex.get(key))
      .filter((entry): entry is LexiconEntry => Boolean(entry))
      .slice(0, limit)
      .map(toWordInfo)
  }
  const exact: LexiconEntry[] = []
  const prefix: LexiconEntry[] = []
  const contains: LexiconEntry[] = []
  for (const entry of directIndex.values()) {
    const word = normalizeWord(entry.word)
    if (word === q) exact.push(entry)
    else if (word.startsWith(q)) prefix.push(entry)
    else if (word.includes(q) || (entry.aliases ?? []).some((alias) => normalizeWord(alias).includes(q))) {
      contains.push(entry)
    }
  }
  return [...exact, ...prefix, ...contains].slice(0, limit).map(toWordInfo)
}

export function lookupLocal(text: string): WordInfo | null {
  const key = normalizeWord(text)
  if (!key) return null
  const entry = directIndex.get(key) ?? aliasIndex.get(key)
  return entry ? toWordInfo(entry) : null
}

/** 兜底用的粗略音标，仅在离线且词库、在线词典都查不到生僻词时使用 */
function roughIpa(text: string): string {
  const parts = text.split(/\s+/).filter(Boolean)
  return (
    '/' +
    parts
      .map((part) => {
        let w = part.toLowerCase().replace(/[^a-z'-]/g, '')
        if (!w) return ''
        const rules: Array<[RegExp, string]> = [
          [/tion/g, 'ʃən'],
          [/sion/g, 'ʒən'],
          [/igh/g, 'aɪ'],
          [/tch/g, 'tʃ'],
          [/dge/g, 'dʒ'],
          [/ph/g, 'f'],
          [/wh/g, 'w'],
          [/ck/g, 'k'],
          [/qu/g, 'kw'],
          [/sh/g, 'ʃ'],
          [/ch/g, 'tʃ'],
          [/th/g, 'θ'],
          [/ng/g, 'ŋ'],
          [/oo/g, 'uː'],
          [/ee/g, 'iː'],
          [/ea/g, 'iː'],
          [/ai/g, 'eɪ'],
          [/ay/g, 'eɪ'],
          [/oa/g, 'oʊ'],
          [/ow/g, 'oʊ'],
          [/ou/g, 'aʊ'],
          [/oi/g, 'ɔɪ'],
          [/oy/g, 'ɔɪ'],
          [/au/g, 'ɔː'],
          [/aw/g, 'ɔː'],
          [/ew/g, 'uː'],
        ]
        for (const [pattern, replacement] of rules) w = w.replace(pattern, replacement)
        const single: Record<string, string> = {
          a: 'æ',
          b: 'b',
          c: 'k',
          d: 'd',
          e: 'e',
          f: 'f',
          g: 'ɡ',
          h: 'h',
          i: 'ɪ',
          j: 'dʒ',
          k: 'k',
          l: 'l',
          m: 'm',
          n: 'n',
          o: 'ɒ',
          p: 'p',
          q: 'k',
          r: 'r',
          s: 's',
          t: 't',
          u: 'ʌ',
          v: 'v',
          w: 'w',
          x: 'ks',
          y: 'i',
          z: 'z',
          "'": '',
          '-': '',
        }
        w = w
          .split('')
          .map((char) => single[char] ?? char)
          .join('')
        // 词尾不发音的 e
        if (w.length > 3 && w.endsWith('e') && !w.endsWith('iːe')) w = w.slice(0, -1)
        return w
      })
      .join(' ') +
    '/'
  )
}

function fallbackInfo(text: string): WordInfo {
  const key = normalizeWord(text) || text.trim()
  return {
    word: text.trim() || key,
    ipa: roughIpa(key),
    zh: '待补充中文释义',
    pos: 'n.',
    exampleEn: `I can see the ${key} in the picture.`,
    exampleZh: `我在图片里看到了 ${key}。`,
  }
}

function isSingleWordEnglish(text: string): boolean {
  return /^[a-z][a-z'-]*$/i.test(text)
}

function translateOnline(text: string, timeoutMs = 3200): Promise<string | null> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|zh-CN`
  return fetchWithTimeout(url, timeoutMs)
    .then((res) => (res.ok ? res.json() : null))
    .then((data: { responseData?: { translatedText?: string } } | null) => {
      const value = data?.responseData?.translatedText
      if (!value || typeof value !== 'string') return null
      const cleaned = value.trim()
      if (!cleaned || cleaned.toLowerCase() === text.toLowerCase()) return null
      return cleaned
    })
    .catch(() => null)
}

async function fetchWithTimeout(url: string, timeoutMs = 3200): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

interface DictionaryResult {
  ipa?: string
  pos?: string
  exampleEn?: string
}

async function queryDictionary(word: string): Promise<DictionaryResult | null> {
  if (!isSingleWordEnglish(word)) return null
  try {
    const res = await fetchWithTimeout(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
      3200,
    )
    if (!res.ok) return null
    const data = (await res.json()) as Array<{
      phonetic?: string
      phonetics?: Array<{ text?: string }>
      meanings?: Array<{
        partOfSpeech?: string
        definitions?: Array<{ example?: string }>
      }>
    }>
    if (!Array.isArray(data) || data.length === 0) return null
    const first = data[0]
    const ipa = first.phonetic || first.phonetics?.find((p) => p.text)?.text
    let pos: string | undefined
    let exampleEn: string | undefined
    for (const meaning of first.meanings ?? []) {
      if (!pos && meaning.partOfSpeech) pos = POS_API_MAP[meaning.partOfSpeech] ?? meaning.partOfSpeech
      if (!exampleEn) {
        for (const definition of meaning.definitions ?? []) {
          if (definition.example) {
            exampleEn = definition.example
            break
          }
        }
      }
    }
    return { ipa, pos, exampleEn }
  } catch {
    return null
  }
}

/**
 * 查询单词信息：本地词库优先；查不到时联网取音标/例句并翻译，仍失败则用规则兜底。
 * 编辑单词时调用，保证音标和例句随新词自动更新。
 */
export async function lookupWordInfo(text: string): Promise<WordInfo> {
  const local = lookupLocal(text)
  if (local) return local
  const key = normalizeWord(text)
  const fallback = fallbackInfo(text)
  if (!key) return fallback
  try {
    const dictionary = await queryDictionary(key)
    const [wordZh, exampleZh] = await Promise.all([
      translateOnline(key),
      dictionary?.exampleEn ? translateOnline(dictionary.exampleEn) : Promise.resolve(null),
    ])
    const zh = wordZh ? wordZh.replace(/[。.!！]+$/g, '') : null
    const exampleEn = dictionary?.exampleEn
    return {
      word: text.trim(),
      ipa: dictionary?.ipa || fallback.ipa,
      zh: zh || fallback.zh,
      pos: dictionary?.pos || 'n.',
      exampleEn: exampleEn || fallback.exampleEn,
      exampleZh: exampleEn
        ? exampleZh || `例句：${exampleEn}`
        : zh
          ? `我在图片里看到了${zh}。`
          : fallback.exampleZh,
    }
  } catch {
    return fallback
  }
}

/** 根据识别模型给出的规范英文词条返回词义信息 */
export function infoForWord(word: string): WordInfo {
  return lookupLocal(word) ?? fallbackInfo(word)
}

/* ------------------------------------------------------------------ */
/* 单词创建                                                             */
/* ------------------------------------------------------------------ */

export function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}_${Date.now().toString(36)}_${random}`
}

export function createWordEntry(
  info: WordInfo,
  options: { boxes?: Box[]; confidence?: number; starred?: boolean; createdAt?: number } = {},
): WordEntry {
  const createdAt = options.createdAt ?? Date.now()
  return {
    id: makeId('w'),
    text: info.word,
    ipa: info.ipa,
    zh: info.zh,
    pos: info.pos,
    exampleEn: info.exampleEn,
    exampleZh: info.exampleZh,
    boxes: options.boxes ?? [],
    confidence: options.confidence,
    starred: options.starred ?? false,
    createdAt,
    progress: newProgress(createdAt),
  }
}

export function applyWordInfo(word: WordEntry, info: WordInfo): WordEntry {
  return {
    ...word,
    text: info.word,
    ipa: info.ipa,
    zh: info.zh,
    pos: info.pos,
    exampleEn: info.exampleEn,
    exampleZh: info.exampleZh,
  }
}

/* ------------------------------------------------------------------ */
/* 日期与复习排期                                                        */
/* ------------------------------------------------------------------ */

export function startOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function addDays(ts: number, days: number): number {
  const d = new Date(ts)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

function daySerial(ts: number): number {
  const d = new Date(ts)
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS)
}

export function daysBetween(fromTs: number, toTs: number): number {
  return daySerial(toTs) - daySerial(fromTs)
}

export function newProgress(now = Date.now()): WordProgress {
  return {
    stage: 0,
    // 新词当天就可以复习，拍完照片后首页和复习角标马上有反馈
    dueAt: startOfDay(now),
    reviews: 0,
    lapses: 0,
  }
}

/** 根据一次「认识 / 不认识」更新艾宾浩斯排期 */
export function scheduleAfterReview(progress: WordProgress, known: boolean, now = Date.now()): WordProgress {
  const today = startOfDay(now)
  if (known) {
    const stage = Math.min(progress.stage + 1, MAX_REVIEW_STAGE)
    return {
      stage,
      dueAt: addDays(today, REVIEW_INTERVALS[stage - 1]),
      reviews: progress.reviews + 1,
      lapses: progress.lapses,
      lastReviewedAt: now,
    }
  }
  return {
    stage: 0,
    dueAt: addDays(today, REVIEW_INTERVALS[0]),
    reviews: progress.reviews + 1,
    lapses: progress.lapses + 1,
    lastReviewedAt: now,
  }
}

/** 今天到期：到期日早于明天 0 点 */
export function isDue(word: WordEntry, now = Date.now()): boolean {
  return word.progress.dueAt < addDays(startOfDay(now), 1)
}

export function isOverdue(word: WordEntry, now = Date.now()): boolean {
  return word.progress.dueAt < startOfDay(now)
}

/** 距离到期的自然日天数：0 今天，1 明天，负数表示已过期 */
export function daysUntilDue(word: WordEntry, now = Date.now()): number {
  return daysBetween(startOfDay(now), word.progress.dueAt)
}

export function reviewHint(word: WordEntry, now = Date.now()): string {
  const days = daysUntilDue(word, now)
  if (days < 0) return `已到期 ${-days} 天`
  if (days === 0) return '今天复习'
  if (days === 1) return '明天复习'
  return `${days} 天后复习`
}

export function reviewDateLabel(word: WordEntry): string {
  return formatMonthDay(word.progress.dueAt)
}

export function formatMonthDay(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function formatDate(ts: number, now = Date.now()): string {
  const d = new Date(ts)
  const sameYear = new Date(now).getFullYear() === d.getFullYear()
  return sameYear ? `${d.getMonth() + 1}月${d.getDate()}日` : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function formatDateWithWeekday(ts: number, now = Date.now()): string {
  const d = new Date(ts)
  const label = formatDate(ts, now)
  return `${label} · ${WEEKDAYS[d.getDay()]}`
}

export function formatClock(ts: number): string {
  const d = new Date(ts)
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}

/** 用识别到的前两个物体给照片起一个中文场景名 */
export function titleFromWords(words: WordEntry[]): string {
  const labels: string[] = []
  for (const word of words) {
    const label = primaryZh(word.zh)
    if (label && label !== '待补充中文释义' && !labels.includes(label)) labels.push(label)
    if (labels.length === 2) break
  }
  return labels.length > 0 ? labels.join(' · ') : '我的随手拍'
}

/* ------------------------------------------------------------------ */
/* 汇总统计                                                             */
/* ------------------------------------------------------------------ */

export interface WordWithPhoto {
  word: WordEntry
  photo: { id: string; title: string; thumb: string; createdAt: number; width: number; height: number }
}

export function countDue(photos: Array<{ words: WordEntry[] }>, now = Date.now()): number {
  let count = 0
  for (const photo of photos) for (const word of photo.words) if (isDue(word, now)) count += 1
  return count
}

export function countWords(photos: Array<{ words: WordEntry[] }>): number {
  let count = 0
  for (const photo of photos) count += photo.words.length
  return count
}

export function getAllWords(photos: Array<{ id: string; title: string; thumb: string; createdAt: number; width: number; height: number; words: WordEntry[] }>): WordWithPhoto[] {
  const result: WordWithPhoto[] = []
  for (const photo of photos) {
    for (const word of photo.words) {
      result.push({
        word,
        photo: {
          id: photo.id,
          title: photo.title,
          thumb: photo.thumb,
          createdAt: photo.createdAt,
          width: photo.width,
          height: photo.height,
        },
      })
    }
  }
  return result
}
