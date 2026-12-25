import { Link } from 'react-router-dom'
import { CalendarClock, Camera, ChevronRight, Star } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { getAllWords, reviewHint, type WordWithPhoto } from '../lib/words'
import { PageIntro } from '../components/PageIntro'
import { SpeakButton } from '../components/SpeakButton'
import { EmptyStarIllustration } from '../components/EmptyIllustration'

export function FavoritesPage() {
  const { photos, toggleStar, toast } = useApp()
  const now = Date.now()
  const favorites = getAllWords(photos).filter((item) => item.word.starred)
  const sourceCount = new Set(favorites.map((item) => item.photo.id)).size

  const handleUnstar = (item: WordWithPhoto) => {
    toggleStar(item.photo.id, item.word.id)
    toast(`已取消收藏「${item.word.text}」`)
  }

  return (
    <div className="page">
      <PageIntro
        eyebrow="YOUR WORDS"
        title="Starred Words"
        subtitle="把总记不牢的词收进来，随时回来听一遍、看一遍。"
      />

      {favorites.length === 0 ? (
        <div className="empty-panel">
          <EmptyStarIllustration className="empty-illustration empty-illustration--star" />
          <h2 className="empty-title">还没有收藏的单词</h2>
          <p className="empty-desc">在照片下方的单词卡上点亮小星星，收藏的词都会汇总到这里，方便反复记。</p>
          <Link to="/" className="btn btn-primary">
            <Camera size={18} aria-hidden="true" />
            去拍照认识新词
          </Link>
        </div>
      ) : (
        <>
          <div className="fav-summary">
            <span>
              <b>{favorites.length}</b> 个收藏词
            </span>
            <i aria-hidden="true">·</i>
            <span>来自 {sourceCount} 张照片</span>
          </div>
          <div className="fav-list">
            {favorites.map((item) => (
              <FavoriteCard key={`${item.photo.id}:${item.word.id}`} item={item} now={now} onUnstar={handleUnstar} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function FavoriteCard({
  item,
  now,
  onUnstar,
}: {
  item: WordWithPhoto
  now: number
  onUnstar: (item: WordWithPhoto) => void
}) {
  const { word, photo } = item
  return (
    <article className="fav-card">
      <div className="fav-head">
        <div className="fav-title">
          <div className="fav-word-line">
            <h2>{word.text}</h2>
            <span className="word-pos">{word.pos}</span>
          </div>
          <p className="fav-ipa">{word.ipa}</p>
          <p className="fav-zh">{word.zh}</p>
        </div>
        <div className="fav-actions">
          <SpeakButton text={word.text} variant="yellow" size="lg" />
          <button
            type="button"
            className="star-btn star-btn--on-cream is-on"
            onClick={() => onUnstar(item)}
            aria-label={`取消收藏 ${word.text}`}
            aria-pressed="true"
          >
            <Star size={18} fill="currentColor" strokeWidth={2.1} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="fav-example">
        <div className="fav-example-copy">
          <span className="example-label">EXAMPLE</span>
          <p className="fav-example-en">{word.exampleEn}</p>
          <p className="example-zh">{word.exampleZh}</p>
        </div>
        <SpeakButton text={word.exampleEn} variant="soft" size="sm" label="听例句发音" />
      </div>

      <div className="fav-foot">
        <Link to={`/photo/${photo.id}?word=${word.id}`} className="fav-source">
          <img src={photo.thumb} alt="" />
          <span className="fav-source-copy">
            <em>来自照片</em>
            <b>{photo.title}</b>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
        <span className="fav-review">
          <CalendarClock size={13} aria-hidden="true" />
          {reviewHint(word, now)}
        </span>
      </div>
    </article>
  )
}
