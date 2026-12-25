import type { PhotoRecord } from '../types'
import { countDue, countWords, daysBetween, formatMonthDay, getAllWords, isDue, primaryZh } from './words'

export type WidgetSize = 'small' | 'medium' | 'large'

export interface WidgetData {
  dueCount: number
  wordCount: number
  photoCount: number
  latest: {
    id: string
    title: string
    thumb: string
    wordCount: number
    createdAt: number
    firstWord: string | null
  } | null
  nextReviewText: string | null
}

export function parseWidgetSize(value: string | null | undefined): WidgetSize {
  return value === 'medium' || value === 'large' ? value : 'small'
}

export function computeWidgetData(photos: PhotoRecord[], now = Date.now()): WidgetData {
  const latestPhoto = photos[0] ?? null
  const upcoming = getAllWords(photos)
    .map((item) => item.word)
    .filter((word) => !isDue(word, now))
    .sort((a, b) => a.progress.dueAt - b.progress.dueAt)

  let nextReviewText: string | null = null
  if (upcoming.length > 0) {
    const nextDueAt = upcoming[0].progress.dueAt
    const count = upcoming.filter((word) => word.progress.dueAt === nextDueAt).length
    const diff = daysBetween(now, nextDueAt)
    const label = diff === 0 ? '今天' : diff === 1 ? '明天' : diff === 2 ? '后天' : formatMonthDay(nextDueAt)
    nextReviewText = `${label} ${count} 个词`
  }

  return {
    dueCount: countDue(photos, now),
    wordCount: countWords(photos),
    photoCount: photos.length,
    latest: latestPhoto
      ? {
          id: latestPhoto.id,
          title: latestPhoto.title,
          thumb: latestPhoto.thumb,
          wordCount: latestPhoto.words.length,
          createdAt: latestPhoto.createdAt,
          firstWord: latestPhoto.words[0] ? primaryZh(latestPhoto.words[0].zh) : null,
        }
      : null,
    nextReviewText,
  }
}
