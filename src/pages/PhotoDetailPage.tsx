import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Camera,
  Check,
  CircleDot,
  Pencil,
  Plus,
  SearchX,
  Tags,
  Trash2,
  X,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import type { WordEntry, WordInfo } from '../types'
import { getPhotoBlob } from '../lib/db'
import { formatDateWithWeekday } from '../lib/words'
import { AnnotatedPhoto, type AnnotationMode } from '../components/AnnotatedPhoto'
import { WordCard } from '../components/WordCard'
import { WordFormSheet } from '../components/WordFormSheet'
import { ConfirmDialog } from '../components/ConfirmDialog'

type EditTarget = { mode: 'add' } | { mode: 'edit'; wordId: string }

export function PhotoDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const {
    photos,
    updatePhoto,
    deletePhoto,
    toggleStar,
    updateWordWithInfo,
    deleteWord,
    addWord,
    toast,
  } = useApp()

  const photo = photos.find((item) => item.id === id)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [imageFailed, setImageFailed] = useState(false)
  const [annotationMode, setAnnotationMode] = useState<AnnotationMode>('cards')
  const [expandedWordId, setExpandedWordId] = useState<string | null>(null)
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null)
  const [deleteWordTarget, setDeleteWordTarget] = useState<WordEntry | null>(null)
  const [deletePhotoOpen, setDeletePhotoOpen] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const freshHandledRef = useRef(false)
  const wordParam = searchParams.get('word')

  const photoId = photo?.id
  useEffect(() => {
    let active = true
    let objectUrl: string | null = null
    setImageFailed(false)
    setImageUrl(null)
    if (!photoId) return
    getPhotoBlob(photoId)
      .then((blob) => {
        if (!active) return
        if (blob) {
          objectUrl = URL.createObjectURL(blob)
          setImageUrl(objectUrl)
        } else {
          setImageFailed(true)
        }
      })
      .catch((error) => {
        console.error('Failed to load photo image', error)
        if (active) setImageFailed(true)
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [photoId])

  // 从首页识别完成后跳转过来，给一个轻提示
  useEffect(() => {
    if (freshHandledRef.current || !photo) return
    const state = location.state as { fresh?: boolean } | null
    if (!state?.fresh) return
    freshHandledRef.current = true
    if (photo.words.length > 0) {
      toast(`识别完成，找到 ${photo.words.length} 个词`, 'success')
    } else {
      toast('这张照片里暂时没有识别到单词，可以手动添加。')
    }
  }, [location.state, photo, toast])

  // 从收藏页跳转过来时，自动展开对应单词卡
  useEffect(() => {
    if (!photo || !wordParam) return
    if (!photo.words.some((word) => word.id === wordParam)) return
    setExpandedWordId(wordParam)
    const timer = window.setTimeout(() => {
      document.getElementById(`word-${wordParam}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 420)
    return () => window.clearTimeout(timer)
  }, [photo?.id, wordParam])

  const editingWord = useMemo<WordEntry | null>(() => {
    if (!photo || !editTarget || editTarget.mode !== 'edit') return null
    return photo.words.find((word) => word.id === editTarget.wordId) ?? null
  }, [photo, editTarget])

  if (!photo) {
    return (
      <div className="page detail-page">
        <header className="detail-top">
          <Link to="/photos" className="icon-btn icon-btn--glass" aria-label="返回照片库">
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <span className="detail-top-label">PHOTO WORDS</span>
          <span className="icon-btn-placeholder" />
        </header>
        <div className="empty-panel">
          <span className="empty-panel-icon">
            <SearchX size={28} aria-hidden="true" />
          </span>
          <h2 className="empty-title">这张照片找不到了</h2>
          <p className="empty-desc">它可能已经被删除。回到照片库，看看其他照片吧。</p>
          <Link to="/photos" className="btn btn-primary">
            回到照片库
          </Link>
        </div>
      </div>
    )
  }

  const now = Date.now()
  const wordCount = photo.words.length
  const allExisting = photo.words.map((word) => word.text)

  const openWordCard = (wordId: string) => {
    setExpandedWordId(wordId)
    window.setTimeout(() => {
      document.getElementById(`word-${wordId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 70)
  }

  const handleStar = (word: WordEntry) => {
    toggleStar(photo.id, word.id)
    toast(word.starred ? `已取消收藏「${word.text}」` : `已收藏「${word.text}」，可在收藏页查看`, word.starred ? 'default' : 'success')
  }

  const handleWordSubmit = async (info: WordInfo) => {
    if (!editTarget) return
    if (editTarget.mode === 'edit') {
      await updateWordWithInfo(photo.id, editTarget.wordId, info)
      toast('已更新音标、释义和例句', 'success')
    } else {
      const created = await addWord(photo.id, info)
      if (created) {
        toast(`已添加「${created.text}」`, 'success')
        setExpandedWordId(created.id)
        window.setTimeout(() => {
          document.getElementById(`word-${created.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 260)
      } else {
        toast('这张照片里已经有这个词了', 'warn')
      }
    }
  }

  const confirmDeleteWord = async () => {
    if (!deleteWordTarget) return
    setActionBusy(true)
    const target = deleteWordTarget
    await deleteWord(photo.id, target.id)
    if (expandedWordId === target.id) setExpandedWordId(null)
    setDeleteWordTarget(null)
    setActionBusy(false)
    toast(`已删除「${target.text}」`)
  }

  const confirmDeletePhoto = async () => {
    setActionBusy(true)
    await deletePhoto(photo.id)
    setActionBusy(false)
    setDeletePhotoOpen(false)
    toast('照片已删除')
    navigate('/photos', { replace: true })
  }

  const goBack = () => {
    // 直接打开照片链接时没有上一页，回到首页而不是离开应用
    const historyIndex = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (historyIndex > 0) navigate(-1)
    else navigate('/')
  }

  const startTitleEdit = () => {
    setTitleDraft(photo.title)
    setEditingTitle(true)
  }

  const saveTitle = async (event: FormEvent) => {
    event.preventDefault()
    const nextTitle = titleDraft.trim()
    if (!nextTitle) {
      toast('标题不能为空', 'warn')
      return
    }
    if (nextTitle !== photo.title) {
      await updatePhoto(photo.id, (current) => ({ ...current, title: nextTitle }))
      toast('标题已更新', 'success')
    }
    setEditingTitle(false)
  }

  return (
    <div className="page detail-page">
      <header className="detail-top">
        <button
          type="button"
          className="icon-btn icon-btn--glass"
          onClick={goBack}
          aria-label="返回上一页"
          data-testid="detail-back"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <span className="detail-top-label">PHOTO WORDS</span>
        <button
          type="button"
          className="icon-btn icon-btn--glass icon-btn--danger"
          onClick={() => setDeletePhotoOpen(true)}
          aria-label="删除整张照片"
          data-testid="delete-photo"
        >
          <Trash2 size={19} aria-hidden="true" />
        </button>
      </header>

      {editingTitle ? (
        <form className="title-edit" onSubmit={saveTitle}>
          <input
            className="title-input"
            value={titleDraft}
            onChange={(event) => setTitleDraft(event.target.value)}
            maxLength={28}
            autoFocus
            aria-label="照片标题"
          />
          <button type="submit" className="icon-btn icon-btn--yellow" aria-label="保存标题">
            <Check size={19} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--glass"
            aria-label="取消修改标题"
            onClick={() => setEditingTitle(false)}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </form>
      ) : (
        <div className="detail-heading">
          <h1 className="detail-title">
            {photo.title}
            <button type="button" className="title-edit-btn" onClick={startTitleEdit} aria-label="修改照片标题">
              <Pencil size={14} aria-hidden="true" />
            </button>
          </h1>
          <p className="detail-meta">
            {formatDateWithWeekday(photo.createdAt)}
            <span aria-hidden="true">·</span>
            {wordCount} 个词
          </p>
        </div>
      )}

      <div className="detail-toolbar">
        <div className="segmented" role="group" aria-label="标注显示方式">
          <button
            type="button"
            className={`segmented-btn ${annotationMode === 'cards' ? 'is-active' : ''}`}
            onClick={() => setAnnotationMode('cards')}
            aria-pressed={annotationMode === 'cards'}
            data-testid="mode-cards"
          >
            <Tags size={15} aria-hidden="true" />
            贴卡
          </button>
          <button
            type="button"
            className={`segmented-btn ${annotationMode === 'dots' ? 'is-active' : ''}`}
            onClick={() => setAnnotationMode('dots')}
            aria-pressed={annotationMode === 'dots'}
            data-testid="mode-dots"
          >
            <CircleDot size={15} aria-hidden="true" />
            只看圆点
          </button>
        </div>
        <span className="detail-toolbar-hint">
          {annotationMode === 'cards' ? '点圆点或标签，查看单词卡' : '点圆点，揭晓答案'}
        </span>
      </div>

      <section className="detail-photo-card" aria-label="带标注的照片">
        <AnnotatedPhoto
          imageSrc={imageUrl ?? photo.thumb}
          words={photo.words}
          imageWidth={photo.width}
          imageHeight={photo.height}
          mode={annotationMode}
          onPickWord={openWordCard}
        />
        {imageFailed && <p className="image-fallback-note">原图读取失败，当前显示的是压缩预览图。</p>}
      </section>

      <div className="detail-words-head">
        <div>
          <span className="eyebrow">WORD LIST</span>
          <h2>
            照片里的单词 <span className="words-count-pill">{wordCount}</span>
          </h2>
        </div>
        <button type="button" className="mini-add" onClick={() => setEditTarget({ mode: 'add' })}>
          <Plus size={16} aria-hidden="true" />
          添加
        </button>
      </div>

      {wordCount === 0 ? (
        <div className="words-empty">
          <span className="words-empty-icon">
            <SearchX size={25} aria-hidden="true" />
          </span>
          <h3>没有识别到单词</h3>
          <p>可能是画面里没有常见的物体，或者角度、光线影响了识别。拍一张更清楚的照片，或者手动添加你想学的单词。</p>
          <div className="words-empty-actions">
            <button type="button" className="btn btn-primary" onClick={() => setEditTarget({ mode: 'add' })}>
              <Plus size={18} aria-hidden="true" />
              手动添加单词
            </button>
            <Link to="/" className="btn btn-dark-outline">
              <Camera size={18} aria-hidden="true" />
              再拍一张
            </Link>
          </div>
        </div>
      ) : (
        <div className="word-list">
          {photo.words.map((word) => (
            <WordCard
              key={word.id}
              word={word}
              expanded={expandedWordId === word.id}
              now={now}
              onToggle={() => setExpandedWordId((current) => (current === word.id ? null : word.id))}
              onStar={() => handleStar(word)}
              onEdit={() => setEditTarget({ mode: 'edit', wordId: word.id })}
              onDelete={() => setDeleteWordTarget(word)}
            />
          ))}
        </div>
      )}

      {editTarget && (
        <WordFormSheet
          key={editTarget.mode === 'edit' ? `edit-${editTarget.wordId}` : 'add'}
          open
          mode={editTarget.mode}
          initialValue={editingWord?.text ?? ''}
          existingWords={allExisting}
          onClose={() => setEditTarget(null)}
          onSubmit={handleWordSubmit}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteWordTarget)}
        title="删掉这个词？"
        message={
          deleteWordTarget
            ? `「${deleteWordTarget.text}」会从这张照片、复习队列和收藏里一起移除，删除后无法恢复。`
            : ''
        }
        confirmLabel={actionBusy ? '删除中…' : '删掉这个词'}
        onConfirm={() => {
          if (!actionBusy) void confirmDeleteWord()
        }}
        onCancel={() => {
          if (!actionBusy) setDeleteWordTarget(null)
        }}
      />

      <ConfirmDialog
        open={deletePhotoOpen}
        title="删除整张照片？"
        message={`照片和其中的 ${wordCount} 个单词会一起删除，相关的收藏和复习进度也会一并清除，无法恢复。`}
        confirmLabel={actionBusy ? '删除中…' : '删除整张照片'}
        onConfirm={() => {
          if (!actionBusy) void confirmDeletePhoto()
        }}
        onCancel={() => {
          if (!actionBusy) setDeletePhotoOpen(false)
        }}
      />
    </div>
  )
}
