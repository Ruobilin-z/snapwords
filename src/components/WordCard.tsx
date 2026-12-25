import { CalendarClock, ChevronDown, ChevronUp, PenLine, Star, Trash2 } from 'lucide-react'
import type { WordEntry } from '../types'
import { isDue, posZh, reviewDateLabel, reviewHint } from '../lib/words'
import { SpeakButton } from './SpeakButton'

interface WordCardProps {
  word: WordEntry
  expanded: boolean
  now: number
  onToggle: () => void
  onStar: () => void
  onEdit: () => void
  onDelete: () => void
}

export function WordCard({ word, expanded, now, onToggle, onStar, onEdit, onDelete }: WordCardProps) {
  if (!expanded) {
    return (
      <article className="word-card" id={`word-${word.id}`}>
        <div className="word-row">
          <button type="button" className="word-row-main" onClick={onToggle} aria-expanded={false}>
            <span className="word-row-line1">
              <span className="word-en">{word.text}</span>
              <span className="word-pos">{word.pos}</span>
            </span>
            <span className="word-row-line2">
              <span className="word-ipa">{word.ipa}</span>
              <span className="word-dot-sep">·</span>
              <span className="word-zh">{word.zh}</span>
            </span>
          </button>
          <SpeakButton text={word.text} variant="yellow" size="md" label={`听 ${word.text} 的发音`} />
          <button
            type="button"
            className={`star-btn ${word.starred ? 'is-on' : ''}`}
            onClick={onStar}
            aria-label={word.starred ? `取消收藏 ${word.text}` : `收藏 ${word.text}`}
            aria-pressed={word.starred}
          >
            <Star size={18} strokeWidth={2.1} fill={word.starred ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="word-chevron"
            onClick={onToggle}
            aria-label={`展开 ${word.text} 的单词卡`}
          >
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        </div>
      </article>
    )
  }

  const dueNow = isDue(word, now)
  return (
    <article className="word-card word-card--open" id={`word-${word.id}`}>
      <div className="word-open-top">
        <div className="word-open-heading">
          <h3 className="big-word">{word.text}</h3>
          <p className="big-ipa">{word.ipa}</p>
          <p className="big-zh">{word.zh}</p>
        </div>
        <div className="word-open-actions">
          <SpeakButton text={word.text} variant="yellow" size="xl" label={`听 ${word.text} 的发音`} />
          <button
            type="button"
            className={`star-btn ${word.starred ? 'is-on' : ''}`}
            onClick={onStar}
            aria-label={word.starred ? `取消收藏 ${word.text}` : `收藏 ${word.text}`}
            aria-pressed={word.starred}
          >
            <Star size={18} strokeWidth={2.1} fill={word.starred ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="word-chips">
        <span className="meta-chip">
          <span className="meta-chip-strong">{posZh(word.pos)}</span>
          <span className="meta-chip-soft">{word.pos}</span>
        </span>
        <span className={`meta-chip ${dueNow ? 'meta-chip--due' : ''}`}>
          <CalendarClock size={13} aria-hidden="true" />
          <span>复习提示：{reviewHint(word, now)}</span>
          <span className="meta-chip-soft">{reviewDateLabel(word)}</span>
        </span>
      </div>

      <div className="example-box">
        <div className="example-top">
          <span className="example-label">EXAMPLE</span>
          <SpeakButton text={word.exampleEn} variant="soft" size="sm" label="听例句发音" />
        </div>
        <p className="example-en">{word.exampleEn}</p>
        <p className="example-zh">{word.exampleZh}</p>
      </div>

      <div className="word-foot">
        <button type="button" className="text-action" onClick={onEdit}>
          <PenLine size={15} aria-hidden="true" />
          认错了？改一下
        </button>
        <button type="button" className="text-action text-action--danger" onClick={onDelete}>
          <Trash2 size={15} aria-hidden="true" />
          删掉这个词
        </button>
        <button type="button" className="collapse-btn" onClick={onToggle} aria-label="收起单词卡">
          <ChevronUp size={18} aria-hidden="true" />
        </button>
      </div>
    </article>
  )
}
