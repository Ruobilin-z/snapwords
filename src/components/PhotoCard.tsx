import { Link } from 'react-router-dom'
import type { PhotoRecord } from '../types'
import { formatDate } from '../lib/words'

interface PhotoCardProps {
  photo: PhotoRecord
  eager?: boolean
  index?: number
}

export function PhotoCard({ photo, eager = false, index = 0 }: PhotoCardProps) {
  return (
    <Link
      to={`/photo/${photo.id}`}
      className="photo-card"
      aria-label={`查看照片：${photo.title}，${photo.words.length} 个词`}
      style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}
    >
      <div className="photo-card-media">
        <img src={photo.thumb} alt={photo.title} loading={eager ? 'eager' : 'lazy'} />
        <span className="photo-card-date">{formatDate(photo.createdAt)}</span>
        <span className={`photo-card-count ${photo.words.length === 0 ? 'is-zero' : ''}`}>
          {photo.words.length} 个词
        </span>
      </div>
      <div className="photo-card-title">{photo.title}</div>
    </Link>
  )
}
