import { Link } from 'react-router-dom'
import { ArrowRight, Camera } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { countWords } from '../lib/words'
import { PageIntro } from '../components/PageIntro'
import { PhotoCard } from '../components/PhotoCard'
import { EmptySceneIllustration } from '../components/EmptyIllustration'

export function PhotosPage() {
  const { photos } = useApp()
  const wordCount = countWords(photos)

  const groups: Array<{ key: string; label: string; items: typeof photos }> = []
  for (const photo of photos) {
    const date = new Date(photo.createdAt)
    const key = `${date.getFullYear()}-${date.getMonth()}`
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.items.push(photo)
    } else {
      groups.push({
        key,
        label: `${date.getFullYear()}年${date.getMonth() + 1}月`,
        items: [photo],
      })
    }
  }

  return (
    <div className="page">
      <PageIntro
        eyebrow="PHOTO LIBRARY"
        title="All Photos"
        subtitle="每一张照片，都是你身边的一页单词书。"
      />

      {photos.length === 0 ? (
        <div className="empty-panel">
          <EmptySceneIllustration className="empty-illustration" />
          <h2 className="empty-title">照片库还是空的</h2>
          <p className="empty-desc">回到首页，拍下身边的第一件东西。拍完会自动识别物体，并把英文贴在照片上。</p>
          <Link to="/" className="btn btn-primary">
            <Camera size={18} aria-hidden="true" />
            去拍第一张
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="library-summary">
            <span>
              <b>{photos.length}</b> 张照片
            </span>
            <i aria-hidden="true">·</i>
            <span>
              <b>{wordCount}</b> 个词
            </span>
            <span className="library-summary-spark" aria-hidden="true">
              ✦
            </span>
          </div>

          {groups.map((group) => (
            <section key={group.key} className="month-group" aria-label={`${group.label}的照片`}>
              <div className="month-head">
                <h2>{group.label}</h2>
                <span>{group.items.length} 张</span>
                <i aria-hidden="true" />
              </div>
              <div className="photo-grid">
                {group.items.map((photo, index) => (
                  <PhotoCard key={photo.id} photo={photo} index={index} eager={index < 2} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  )
}
