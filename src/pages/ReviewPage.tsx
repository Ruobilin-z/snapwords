import { useMemo } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarClock, Camera, Hourglass, Play, RotateCcw, Sparkles } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { PageIntro } from '../components/PageIntro'
import {
  countDue,
  countWords,
  formatDateWithWeekday,
  formatMonthDay,
  getAllWords,
  isDue,
  startOfDay,
} from '../lib/words'
import { loadReviewSession, reconcileSession } from '../lib/reviewSession'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const REVIEW_STEPS = [
  { title: '先回忆', desc: '看着照片里的标记，先试着说出英文。' },
  { title: '再揭晓', desc: '点「显示答案」，对照音标、释义和例句。' },
  { title: '诚实判断', desc: '认识就拉长间隔；不认识，本轮会再出现一次。' },
]

interface ScheduleGroup {
  ts: number
  count: number
  label: string
  weekday: string
}

export function ReviewPage() {
  const { photos } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const now = Date.now()
  const totalWords = countWords(photos)
  const dueCount = countDue(photos, now)

  const active = useMemo(() => {
    const stored = loadReviewSession()
    return stored ? reconcileSession(stored, photos) : null
    // 每次回到复习页都读取一次进度，并随照片数据变化重新校验
  }, [photos, location.key])

  const upcomingGroups = useMemo<ScheduleGroup[]>(() => {
    const byDay = new Map<number, number>()
    for (const word of getAllWords(photos).map((item) => item.word)) {
      if (isDue(word, now)) continue
      const dayStart = startOfDay(word.progress.dueAt)
      byDay.set(dayStart, (byDay.get(dayStart) ?? 0) + 1)
    }
    return [...byDay.entries()]
      .sort((a, b) => a[0] - b[0])
      .slice(0, 5)
      .map(([ts, count]) => {
        const diff = Math.round((startOfDay(ts) - startOfDay(now)) / 86_400_000)
        const label = diff === 0 ? '今天' : diff === 1 ? '明天' : diff === 2 ? '后天' : formatMonthDay(ts)
        return { ts, count, label, weekday: WEEKDAYS[new Date(ts).getDay()] }
      })
  }, [photos, now])

  const upcomingCount = getAllWords(photos).filter((item) => !isDue(item.word, now)).length
  const nextDue = upcomingGroups[0]
  const maxGroup = Math.max(1, ...upcomingGroups.map((group) => group.count))
  const activeRemaining = active ? active.items.length - active.index : 0
  const activeDone = active
    ? new Set(active.items.slice(0, active.index).map((item) => item.key)).size
    : 0
  const activeTotal = active ? new Set(active.items.map((item) => item.key)).size : 0

  let kicker = 'TODAY’S REVIEW'
  let bigNumber = dueCount
  let numberLabel = '个词今天到期'
  let description = '按遗忘曲线排好队了。先看图回忆，再看答案。'
  let hint: string | null = null
  let primaryLabel = '开始复习'
  let primaryAction: (() => void) | null = null

  if (active) {
    kicker = 'KEEP GOING'
    bigNumber = activeRemaining
    numberLabel = '个词还没练完'
    description = '上次的复习进度已经保存，接着练完它吧。'
    primaryLabel = '继续复习'
    primaryAction = () => navigate(`/review/session/${active.mode}`)
    hint = `已练 ${activeDone} / ${activeTotal} 个词 · ${active.mode === 'early' ? '提前练习' : '今日复习'}`
  } else if (dueCount > 0) {
    primaryAction = () => navigate('/review/session/due?fresh=1')
    hint = upcomingCount > 0 ? `另有 ${upcomingCount} 个词还没到复习时间。` : '把今天的词清空，记忆会更牢。'
  } else if (totalWords > 0) {
    kicker = 'ALL CAUGHT UP'
    bigNumber = 0
    numberLabel = '今天没有到期的词'
    description = nextDue
      ? `记忆正在保鲜期。下次复习：${nextDue.label} · ${nextDue.count} 个词。`
      : '记忆正在保鲜期，下次到期时再来复习吧。'
    primaryLabel = '提前练一轮'
    primaryAction = () => navigate('/review/session/early?fresh=1')
    hint = '提前练习也会按你的记忆情况更新下一次复习时间。'
  } else {
    kicker = 'EMPTY QUEUE'
    bigNumber = 0
    numberLabel = '还没有可复习的单词'
    description = '拍下身边的东西，认识第一个词后，它会在明天出现在这里。'
    primaryLabel = '去拍第一张照片'
    hint = null
  }

  return (
    <div className="page">
      <PageIntro
        eyebrow="REVIEW TIME"
        title="Review"
        subtitle="按艾宾浩斯遗忘曲线，在快要忘记时再见一面。"
      />

      <section className="review-hero-card" aria-labelledby="review-hero-label">
        <span className="review-hero-orbit review-hero-orbit--one" aria-hidden="true" />
        <span className="review-hero-orbit review-hero-orbit--two" aria-hidden="true" />
        <div className="review-hero-top">
          <span className="eyebrow">{kicker}</span>
          <span className="review-hero-date">{formatDateWithWeekday(now)}</span>
        </div>

        <div className="review-hero-main">
          <div className="review-hero-number" aria-hidden="true">
            {bigNumber}
          </div>
          <div className="review-hero-copy">
            <strong id="review-hero-label">{numberLabel}</strong>
            <p>{description}</p>
          </div>
          <Sparkles className="review-hero-spark" size={28} aria-hidden="true" />
        </div>

        {active && (
          <div className="review-progress">
            <div className="review-progress-track">
              <span style={{ width: `${activeTotal ? Math.min(100, (activeDone / activeTotal) * 100) : 0}%` }} />
            </div>
            <span>{activeRemaining} 个待练</span>
          </div>
        )}

        <div className="review-hero-actions">
          {primaryAction ? (
            <button type="button" className="btn btn-primary btn-wide" onClick={primaryAction}>
              <Play size={18} fill="currentColor" aria-hidden="true" />
              {primaryLabel}
            </button>
          ) : (
            <Link to="/" className="btn btn-primary btn-wide">
              <Camera size={18} aria-hidden="true" />
              {primaryLabel}
            </Link>
          )}
          {active && active.mode !== 'due' && dueCount > 0 && (
            <button
              type="button"
              className="btn btn-dark-outline btn-wide"
              onClick={() => navigate('/review/session/due?fresh=1')}
            >
              开始今天的到期复习（{dueCount}）
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
        </div>

        {hint && <p className="review-hero-hint">{hint}</p>}

        {!active && (
          <div className="review-hero-quick">
            <span>
              <CalendarClock size={14} aria-hidden="true" /> 今天 {dueCount} 个
            </span>
            <i aria-hidden="true" />
            <span>
              <Hourglass size={14} aria-hidden="true" /> 之后 {upcomingCount} 个
            </span>
            <i aria-hidden="true" />
            <span>
              <RotateCcw size={14} aria-hidden="true" /> 共 {totalWords} 个
            </span>
          </div>
        )}
      </section>

      {upcomingGroups.length > 0 && (
        <section className="review-card schedule-card" aria-labelledby="upcoming-title">
          <div className="review-card-head">
            <div>
              <span className="eyebrow">UPCOMING</span>
              <h2 id="upcoming-title">接下来的复习</h2>
            </div>
            <span className="review-card-meta">按天排期</span>
          </div>
          <ul className="schedule-list">
            {upcomingGroups.map((group) => (
              <li key={group.ts} className="schedule-row">
                <div className="schedule-day">
                  <b>{group.label}</b>
                  <span>{group.weekday}</span>
                </div>
                <div className="schedule-bar">
                  <span style={{ width: `${Math.max(10, (group.count / maxGroup) * 100)}%` }} />
                </div>
                <div className="schedule-count">
                  <b>{group.count}</b>
                  <span>个词</span>
                </div>
              </li>
            ))}
          </ul>
          <p className="schedule-foot">每次点「认识」，间隔就会拉长：1 → 2 → 4 → 7 → 15 → 30 → 60 天。</p>
        </section>
      )}

      <section className="review-card tips-card" aria-labelledby="review-tips-title">
        <div className="review-card-head">
          <div>
            <span className="eyebrow">HOW IT WORKS</span>
            <h2 id="review-tips-title">怎么复习？</h2>
          </div>
        </div>
        <div className="tip-grid">
          {REVIEW_STEPS.map((step, index) => (
            <div className="tip-item" key={step.title}>
              <span className="tip-number">0{index + 1}</span>
              <b>{step.title}</b>
              <p>{step.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
