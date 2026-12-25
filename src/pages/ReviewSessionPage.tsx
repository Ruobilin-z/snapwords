import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Eye,
  LoaderCircle,
  PartyPopper,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import type {
  PhotoRecord,
  ReviewItem,
  ReviewMode,
  ReviewSessionState,
  ReviewSummary,
  WordEntry,
} from '../types'
import { SpeakButton } from '../components/SpeakButton'
import { Brand } from '../components/Brand'
import {
  createSession,
  buildDueQueue,
  buildEarlyQueue,
  clearLastSummary,
  clearReviewSession,
  loadLastSummary,
  loadReviewSession,
  reconcileSession,
  saveLastSummary,
  saveReviewSession,
} from '../lib/reviewSession'
import {
  isDue,
  posZh,
  reviewHint,
  scheduleAfterReview,
  getAllWords,
} from '../lib/words'

const SUMMARY_MAX_AGE_MS = 1000 * 60 * 30

function resolveReviewKey(photos: PhotoRecord[], key: string): { photo: PhotoRecord; word: WordEntry } | null {
  const separator = key.indexOf('::')
  if (separator < 0) return null
  const photoId = key.slice(0, separator)
  const wordId = key.slice(separator + 2)
  const photo = photos.find((item) => item.id === photoId)
  const word = photo?.words.find((item) => item.id === wordId)
  return photo && word ? { photo, word } : null
}

export function ReviewSessionPage() {
  const { photos, patchWord, loading } = useApp()
  const navigate = useNavigate()
  const params = useParams()
  const location = useLocation()
  const modeParam: ReviewMode | null = params.mode === 'due' || params.mode === 'early' ? params.mode : null
  const fresh = new URLSearchParams(location.search).get('fresh') === '1'

  const [session, setSession] = useState<ReviewSessionState | null>(null)
  const [summary, setSummary] = useState<ReviewSummary | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [initialized, setInitialized] = useState(false)
  const initRef = useRef(false)
  const lockRef = useRef(false)

  useEffect(() => {
    if (loading || initRef.current) return
    initRef.current = true
    if (!modeParam) {
      navigate('/review', { replace: true })
      return
    }

    const storedRaw = loadReviewSession()
    if (!fresh && storedRaw) {
      const stored = reconcileSession(storedRaw, photos)
      if (stored) {
        saveReviewSession(stored)
        setSession(stored)
        setRevealed(false)
        setInitialized(true)
        return
      }
    }

    if (!fresh) {
      const last = loadLastSummary()
      if (last && Date.now() - last.finishedAt < SUMMARY_MAX_AGE_MS) {
        setSummary(last)
        setInitialized(true)
        return
      }
    }

    const items = modeParam === 'due' ? buildDueQueue(photos, Date.now()) : buildEarlyQueue(photos, Date.now())
    if (items.length === 0) {
      navigate('/review', { replace: true })
      return
    }
    const next = createSession(modeParam, items, Date.now())
    clearReviewSession()
    clearLastSummary()
    saveReviewSession(next)
    setSession(next)
    setRevealed(false)
    setInitialized(true)
  }, [loading, fresh, modeParam, photos, navigate])

  const currentItem: ReviewItem | null =
    session && session.index < session.items.length ? session.items[session.index] : null
  const currentPhoto = currentItem ? photos.find((photo) => photo.id === currentItem.photoId) : undefined
  const currentWord = currentPhoto && currentItem
    ? currentPhoto.words.find((word) => word.id === currentItem.wordId)
    : undefined

  // 极端情况：离开复习期间有单词被删除，自动跳到下一个有效词条
  useEffect(() => {
    if (!session || summary) return
    const item = session.items[session.index]
    if (!item) return
    const exists = photos.some((photo) => photo.id === item.photoId && photo.words.some((word) => word.id === item.wordId))
    if (exists) return
    let nextIndex = session.index + 1
    while (nextIndex < session.items.length) {
      const candidate = session.items[nextIndex]
      const ok = photos.some(
        (photo) => photo.id === candidate.photoId && photo.words.some((word) => word.id === candidate.wordId),
      )
      if (ok) break
      nextIndex += 1
    }
    if (nextIndex >= session.items.length) {
      clearReviewSession()
      navigate('/review', { replace: true })
      return
    }
    const next = { ...session, index: nextIndex }
    saveReviewSession(next)
    setSession(next)
    setRevealed(false)
  }, [photos, session, summary, navigate])

  const handleAnswer = useCallback(
    (known: boolean) => {
      if (!session || summary || lockRef.current) return
      const item = session.items[session.index]
      if (!item) return
      lockRef.current = true
      window.setTimeout(() => {
        lockRef.current = false
      }, 240)

      const firstPass = !item.repeated
      const now = Date.now()
      if (firstPass) {
        void patchWord(item.photoId, item.wordId, (word) => ({
          ...word,
          progress: scheduleAfterReview(word.progress, known, now),
        }))
      }

      let nextItems = session.items
      if (!known && firstPass) {
        nextItems = [...session.items, { ...item, repeated: true }]
      }
      const nextMissed =
        !known && !session.missedKeys.includes(item.key)
          ? [...session.missedKeys, item.key]
          : session.missedKeys
      const nextKnownCount = session.knownCount + (known && firstPass ? 1 : 0)
      const nextIndex = session.index + 1

      if (nextIndex >= nextItems.length) {
        const finished: ReviewSummary = {
          mode: session.mode,
          total: session.total,
          knownFirstTry: nextKnownCount,
          missed: nextMissed.length,
          missedKeys: nextMissed,
          finishedAt: now,
        }
        clearReviewSession()
        saveLastSummary(finished)
        setSummary(finished)
        setSession(null)
        setRevealed(false)
        return
      }

      const next: ReviewSessionState = {
        ...session,
        items: nextItems,
        index: nextIndex,
        missedKeys: nextMissed,
        knownCount: nextKnownCount,
      }
      saveReviewSession(next)
      setSession(next)
      setRevealed(false)
    },
    [patchWord, session, summary],
  )

  useEffect(() => {
    if (!session || summary) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (!revealed) {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault()
          setRevealed(true)
        }
        return
      }
      if (event.key === '1' || event.key === 'ArrowLeft') {
        event.preventDefault()
        handleAnswer(false)
      } else if (event.key === '2' || event.key === 'ArrowRight') {
        event.preventDefault()
        handleAnswer(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [session, summary, revealed, handleAnswer])

  if (!initialized) {
    return (
      <div className="session-page session-page--loading">
        <LoaderCircle size={28} className="spin" aria-hidden="true" />
        <p>正在准备复习…</p>
      </div>
    )
  }

  if (summary) {
    return <SummaryScreen summary={summary} />
  }

  if (!session || !currentItem || !currentPhoto || !currentWord) {
    return (
      <div className="session-page session-page--loading">
        <LoaderCircle size={28} className="spin" aria-hidden="true" />
        <p>正在翻到下一张卡片…</p>
      </div>
    )
  }

  const seenKeys = new Set(session.items.slice(0, session.index).map((item) => item.key))
  const totalUnique = new Set(session.items.map((item) => item.key)).size
  const firstDone = seenKeys.size
  const remaining = session.items.length - session.index
  const modeLabel = session.mode === 'early' ? '提前练习' : '今日复习'

  return (
    <div className="session-page">
      <header className="session-top">
        <button
          type="button"
          className="session-exit"
          onClick={() => navigate('/review')}
          aria-label="暂时离开复习，进度会自动保存"
          data-testid="review-exit"
        >
          <X size={21} aria-hidden="true" />
        </button>
        <div className="session-progress">
          <div className="session-progress-labels">
            <span>{modeLabel}</span>
            <span>
              已练 {firstDone} / {totalUnique}
            </span>
          </div>
          <div className="session-progress-track">
            <span style={{ width: `${totalUnique ? Math.min(100, (firstDone / totalUnique) * 100) : 0}%` }} />
          </div>
        </div>
        <div className="session-remaining">
          还剩 <b>{remaining}</b> 个
        </div>
      </header>

      <div className="session-scroll">
        <div className="session-stage">
          <article
            className={`flashcard ${revealed ? 'is-revealed' : ''}`}
            key={`${currentItem.key}:${session.index}`}
            data-testid="review-card"
          >
            <ReviewPhoto
              photo={currentPhoto}
              word={currentWord}
              repeated={currentItem.repeated}
              modeLabel={modeLabel}
            />

            {!revealed ? (
              <div className="flashcard-question">
                <p className="eyebrow">WHAT IS IT?</p>
                <h1>这是什么？</h1>
                <p className="flash-hint">
                  {currentWord.boxes.length > 0
                    ? '看着照片里黄色标记的位置，试着说出它的英文。'
                    : `这张照片没有定位到具体物体。提示：表示「${wordShortZh(currentWord)}」的英文是什么？`}
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-wide"
                  onClick={() => setRevealed(true)}
                  data-testid="review-reveal"
                >
                  <Eye size={18} aria-hidden="true" />
                  显示答案
                </button>
                <p className="keyboard-hint">空格显示答案 · 1 不认识 · 2 认识</p>
              </div>
            ) : (
              <div className="flashcard-answer">
                <div className="flash-answer-top">
                  <div className="flash-answer-heading">
                    <h1 className="flash-word">{currentWord.text}</h1>
                    <p className="flash-ipa">{currentWord.ipa}</p>
                  </div>
                  <SpeakButton text={currentWord.text} variant="yellow" size="lg" />
                </div>
                <p className="flash-zh">{currentWord.zh}</p>
                <div className="flash-meta">
                  <span className="meta-chip">
                    <span className="meta-chip-strong">{posZh(currentWord.pos)}</span>
                    <span className="meta-chip-soft">{currentWord.pos}</span>
                  </span>
                  <span className={`meta-chip ${isDue(currentWord, Date.now()) ? 'meta-chip--due' : ''}`}>
                    <CalendarClock size={13} aria-hidden="true" />
                    {reviewHint(currentWord, Date.now())}
                  </span>
                </div>
                <div className="flash-example">
                  <div className="example-top">
                    <span className="example-label">EXAMPLE</span>
                    <SpeakButton text={currentWord.exampleEn} variant="soft" size="xs" label="听例句发音" />
                  </div>
                  <p className="flash-example-en">{currentWord.exampleEn}</p>
                  <p className="flash-example-zh">{currentWord.exampleZh}</p>
                </div>
              </div>
            )}
          </article>
        </div>
      </div>

      {revealed && (
        <footer className="session-actions">
          <button
            type="button"
            className="btn session-btn session-btn--unknown"
            onClick={() => handleAnswer(false)}
            data-testid="review-unknown"
          >
            <X size={20} strokeWidth={2.4} aria-hidden="true" />
            不认识
            <span className="key-hint">1</span>
          </button>
          <button
            type="button"
            className="btn session-btn session-btn--known"
            onClick={() => handleAnswer(true)}
            data-testid="review-known"
          >
            <Check size={20} strokeWidth={2.6} aria-hidden="true" />
            认识
            <span className="key-hint">2</span>
          </button>
        </footer>
      )}
    </div>
  )
}

function wordShortZh(word: WordEntry): string {
  return word.zh.split(/[；;]/)[0]?.trim() || word.zh
}

function ReviewPhoto({
  photo,
  word,
  repeated,
  modeLabel,
}: {
  photo: PhotoRecord
  word: WordEntry
  repeated: boolean
  modeLabel: string
}) {
  const areaRef = useRef<HTMLDivElement>(null)
  const [dims, setDims] = useState({ w: 0, h: 0 })

  useLayoutEffect(() => {
    const node = areaRef.current
    if (!node) return
    const update = () => {
      const rect = node.getBoundingClientRect()
      setDims((prev) => {
        const w = Math.round(rect.width)
        const h = Math.round(rect.height)
        return prev.w === w && prev.h === h ? prev : { w, h }
      })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const scale = dims.w > 0 && dims.h > 0 ? Math.min(dims.w / photo.width, dims.h / photo.height) : 0
  const displayedW = photo.width * scale
  const displayedH = photo.height * scale
  const offsetX = (dims.w - displayedW) / 2
  const offsetY = (dims.h - displayedH) / 2
  const boxes = word.boxes.slice(0, 3)

  return (
    <div ref={areaRef} className="flash-photo-area">
      <img className="flash-photo-bg" src={photo.thumb} alt="" aria-hidden="true" draggable={false} />
      <img className="flash-photo" src={photo.thumb} alt={`照片：${photo.title}`} draggable={false} />
      {scale > 0 &&
        boxes.map((box, index) => (
          <span
            key={index}
            className="flash-marker"
            style={{
              left: offsetX + (box.ax ?? box.x + box.w / 2) * displayedW,
              top: offsetY + (box.ay ?? box.y + box.h / 2) * displayedH,
            }}
            aria-hidden="true"
          >
            <span className="flash-marker-core" />
          </span>
        ))}
      <div className="flash-photo-badges">
        <span className={`flash-chip ${repeated ? 'is-repeat' : ''}`}>
          {repeated ? '本轮再记一次' : modeLabel}
        </span>
        <span className="flash-chip flash-chip--title">来自「{photo.title}」</span>
      </div>
    </div>
  )
}

function SummaryScreen({ summary }: { summary: ReviewSummary }) {
  const { photos } = useApp()
  const navigate = useNavigate()
  const now = Date.now()
  const missedItems = summary.missedKeys
    .map((key) => resolveReviewKey(photos, key))
    .filter((item): item is { photo: PhotoRecord; word: WordEntry } => Boolean(item))
  const remembered = Math.max(0, summary.total - summary.missed)
  const upcomingCount = getAllWords(photos).filter((item) => !isDue(item.word, now)).length
  const title = summary.mode === 'early' ? '提前练完了！' : '今天的复习完成了'

  return (
    <div className="session-page summary-page" data-testid="review-summary">
      <header className="summary-top">
        <Brand />
        <button type="button" className="text-action summary-back" onClick={() => navigate('/review')}>
          返回复习页
        </button>
      </header>

      <div className="summary-scroll">
        <div className="summary-hero">
          <span className="summary-burst" aria-hidden="true">
            <Sparkles className="summary-burst-one" size={22} />
            <Sparkles className="summary-burst-two" size={16} />
          </span>
          <div className="summary-badge">
            <PartyPopper size={30} strokeWidth={1.9} aria-hidden="true" />
          </div>
          <p className="eyebrow">ROUND COMPLETE</p>
          <h1 className="summary-title-en">Nice work!</h1>
          <p className="summary-title-zh">{title}</p>
          {summary.mode === 'due' ? (
            <p className="summary-sub">到期的词都复习过了，它们会按「认识」的情况排到后面的日子里。</p>
          ) : (
            <p className="summary-sub">这一轮提前练习已经完成，复习时间也已经根据你的回答更新。</p>
          )}
        </div>

        <div className="summary-stats">
          <div className="summary-stat">
            <b>{summary.total}</b>
            <span>本轮词数</span>
          </div>
          <div className="summary-stat summary-stat--good">
            <b>{remembered}</b>
            <span>记住了</span>
          </div>
          <div className={`summary-stat ${summary.missed > 0 ? 'summary-stat--warn' : ''}`}>
            <b>{summary.missed}</b>
            <span>再加强</span>
          </div>
        </div>

        {missedItems.length > 0 && (
          <section className="summary-missed">
            <div className="summary-missed-head">
              <h2>这几个词，明天再见一次</h2>
              <span>{missedItems.length} 个</span>
            </div>
            <div className="summary-missed-list">
              {missedItems.map(({ photo, word }) => (
                <div className="summary-missed-item" key={`${photo.id}:${word.id}`}>
                  <img src={photo.thumb} alt="" />
                  <div className="summary-missed-copy">
                    <b>{word.text}</b>
                    <span>{word.zh.split('；')[0]}</span>
                  </div>
                  <SpeakButton text={word.text} variant="yellow" size="sm" />
                </div>
              ))}
            </div>
            <p className="summary-missed-note">没认出来的词已经重新从 1 天后开始排期，不认识的词本轮还多出现了一次。</p>
          </section>
        )}

        <div className="summary-actions">
          <button
            type="button"
            className="btn btn-primary btn-wide"
            onClick={() => navigate('/review')}
            data-testid="summary-back"
          >
            <ArrowLeft size={18} aria-hidden="true" />
            回到复习页
          </button>
          {upcomingCount > 0 && (
            <button
              type="button"
              className="btn btn-dark-outline btn-wide"
              onClick={() => navigate('/review/session/early?fresh=1')}
            >
              <RotateCcw size={17} aria-hidden="true" />
              {summary.mode === 'due' ? '提前再练一轮' : '再练一轮'}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="summary-foot">每一次「认识」，都会把下一次见面推得更远一点。</p>
      </div>
    </div>
  )
}
