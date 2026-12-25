import type { PhotoRecord, ReviewItem, ReviewMode, ReviewSessionState, ReviewSummary } from '../types'
import { isDue } from './words'

const SESSION_KEY = 'snapwords.review.session.v1'
const SUMMARY_KEY = 'snapwords.review.summary.v1'
const MAX_SESSION_AGE_MS = 1000 * 60 * 60 * 24 * 30

export function makeReviewKey(photoId: string, wordId: string): string {
  return `${photoId}::${wordId}`
}

function allReviewItems(photos: PhotoRecord[]): Array<{ item: ReviewItem; dueAt: number; createdAt: number }> {
  const rows: Array<{ item: ReviewItem; dueAt: number; createdAt: number }> = []
  for (const photo of photos) {
    for (const word of photo.words) {
      rows.push({
        item: {
          key: makeReviewKey(photo.id, word.id),
          photoId: photo.id,
          wordId: word.id,
          repeated: false,
        },
        dueAt: word.progress.dueAt,
        createdAt: photo.createdAt,
      })
    }
  }
  return rows
}

/** 今天到期的词，按到期先后排列 */
export function buildDueQueue(photos: PhotoRecord[], now = Date.now()): ReviewItem[] {
  return allReviewItems(photos)
    .filter(({ item }) => {
      const photo = photos.find((p) => p.id === item.photoId)
      const word = photo?.words.find((w) => w.id === item.wordId)
      return word ? isDue(word, now) : false
    })
    .sort((a, b) => a.dueAt - b.dueAt || a.createdAt - b.createdAt)
    .map(({ item }) => item)
}

/** 还没到期的词，提前练一轮 */
export function buildEarlyQueue(photos: PhotoRecord[], now = Date.now()): ReviewItem[] {
  return allReviewItems(photos)
    .filter(({ item }) => {
      const photo = photos.find((p) => p.id === item.photoId)
      const word = photo?.words.find((w) => w.id === item.wordId)
      return word ? !isDue(word, now) : false
    })
    .sort((a, b) => a.dueAt - b.dueAt || a.createdAt - b.createdAt)
    .map(({ item }) => item)
}

export function createSession(mode: ReviewMode, items: ReviewItem[], now = Date.now()): ReviewSessionState {
  return {
    mode,
    items,
    index: 0,
    missedKeys: [],
    knownCount: 0,
    startedAt: now,
    total: items.length,
  }
}

function photoWordExists(photos: PhotoRecord[], photoId: string, wordId: string): boolean {
  return Boolean(photos.find((p) => p.id === photoId)?.words.some((w) => w.id === wordId))
}

/**
 * 清理已经失效（单词或照片被删）的复习条目。
 * index 指向当前题，删除已答过的条目不应影响当前题。
 */
export function reconcileSession(session: ReviewSessionState, photos: PhotoRecord[]): ReviewSessionState | null {
  if (!session.items.length) return null
  let validBeforeCurrent = 0
  for (let i = 0; i < Math.min(session.index, session.items.length); i += 1) {
    const item = session.items[i]
    if (photoWordExists(photos, item.photoId, item.wordId)) validBeforeCurrent += 1
  }
  const items = session.items.filter((item) => photoWordExists(photos, item.photoId, item.wordId))
  if (!items.length || validBeforeCurrent >= items.length) return null
  return {
    ...session,
    items,
    index: validBeforeCurrent,
    total: Math.max(items.length, session.total),
  }
}

export function loadReviewSession(): ReviewSessionState | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ReviewSessionState
    if (
      !parsed ||
      !Array.isArray(parsed.items) ||
      typeof parsed.index !== 'number' ||
      parsed.index < 0 ||
      parsed.index >= parsed.items.length ||
      (parsed.mode !== 'due' && parsed.mode !== 'early') ||
      !Array.isArray(parsed.missedKeys)
    ) {
      return null
    }
    if (Date.now() - parsed.startedAt > MAX_SESSION_AGE_MS) return null
    return parsed
  } catch {
    return null
  }
}

export function saveReviewSession(session: ReviewSessionState): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // 忽略隐私模式下的存储异常，内存中的复习仍可继续
  }
}

export function clearReviewSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // 忽略
  }
}

export function saveLastSummary(summary: ReviewSummary): void {
  try {
    sessionStorage.setItem(SUMMARY_KEY, JSON.stringify(summary))
  } catch {
    // 忽略
  }
}

export function loadLastSummary(): ReviewSummary | null {
  try {
    const raw = sessionStorage.getItem(SUMMARY_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ReviewSummary
    if (!parsed || typeof parsed.finishedAt !== 'number' || !Array.isArray(parsed.missedKeys)) return null
    return parsed
  } catch {
    return null
  }
}

export function clearLastSummary(): void {
  try {
    sessionStorage.removeItem(SUMMARY_KEY)
  } catch {
    // 忽略
  }
}
