import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Camera, ImagePlus, LayoutGrid, ShieldCheck, Star } from 'lucide-react'
import { useApp } from '../context/AppContext'
import type { PhotoRecord } from '../types'
import { countDue, countWords, makeId, titleFromWords } from '../lib/words'
import { prepareImage, type PreparedImage } from '../lib/image'
import { Brand } from '../components/Brand'
import { PhotoCard } from '../components/PhotoCard'
import { EmptySceneIllustration } from '../components/EmptyIllustration'
import { RecognitionOverlay, type RecognitionPhase } from '../components/RecognitionOverlay'

interface RecognitionState {
  phase: RecognitionPhase
  previewUrl: string | null
  error: string | null
  prepared: PreparedImage | null
  canRetry: boolean
  canSaveAnyway: boolean
  loadProgress: number | null
}

const MIN_SCAN_MS = 1600

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '出了点小问题，请再试一次。'
}

export function HomePage() {
  const { photos, addPhoto } = useApp()
  const navigate = useNavigate()
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const runIdRef = useRef(0)
  const previewUrlRef = useRef<string | null>(null)
  const [recognition, setRecognition] = useState<RecognitionState | null>(null)

  const dueCount = countDue(photos, Date.now())
  const wordCount = countWords(photos)
  const recentPhotos = photos.slice(0, 6)

  useEffect(() => {
    return () => {
      runIdRef.current += 1
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
        previewUrlRef.current = null
      }
    }
  }, [])

  const dropPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
  }, [])

  const savePhotoAndGo = useCallback(
    async (prepared: PreparedImage, words: PhotoRecord['words'], runId: number) => {
      const createdAt = Date.now()
      const photo: PhotoRecord = {
        id: makeId('p'),
        title: titleFromWords(words),
        createdAt,
        width: prepared.width,
        height: prepared.height,
        thumb: prepared.thumb,
        words,
      }
      await addPhoto(photo, prepared.blob)
      if (runIdRef.current !== runId) return
      runIdRef.current += 1
      dropPreview()
      setRecognition(null)
      navigate(`/photo/${photo.id}`, { state: { fresh: true } })
    },
    [addPhoto, dropPreview, navigate],
  )

  const detectAndSave = useCallback(
    async (prepared: PreparedImage, runId: number) => {
      let saving = false
      try {
        // 增强识别模型体积较大，只在真正拍照/选图时按需加载
        const { recognizeScene } = await import('../lib/detector')
        if (runIdRef.current !== runId) return
        let scanStartedAt = performance.now()
        const words = await recognizeScene(
          prepared.blob,
          (phase) => {
            if (runIdRef.current !== runId) return
            if (phase === 'scanning') scanStartedAt = performance.now()
            setRecognition((prev) =>
              prev
                ? {
                    ...prev,
                    phase: phase === 'scanning' ? 'scanning' : 'loading',
                    error: null,
                    loadProgress: phase === 'scanning' ? null : prev.loadProgress,
                  }
                : prev,
            )
          },
          (percent) => {
            if (runIdRef.current !== runId) return
            setRecognition((prev) => (prev ? { ...prev, loadProgress: percent } : prev))
          },
        )
        const remaining = MIN_SCAN_MS - (performance.now() - scanStartedAt)
        if (remaining > 0) await wait(remaining)
        if (runIdRef.current !== runId) return
        setRecognition((prev) => (prev ? { ...prev, phase: 'saving' } : prev))
        saving = true
        await savePhotoAndGo(prepared, words, runId)
      } catch (error) {
        if (runIdRef.current !== runId) return
        console.error('Recognition failed', error)
        setRecognition((prev) =>
          prev
            ? {
                ...prev,
                phase: 'error',
                error: errorMessage(error),
                canRetry: !saving,
                canSaveAnyway: !saving && Boolean(prev.prepared),
              }
            : prev,
        )
      }
    },
    [savePhotoAndGo],
  )

  const handleFile = useCallback(
    async (file: File) => {
      const runId = ++runIdRef.current
      dropPreview()
      setRecognition({
        phase: 'preparing',
        previewUrl: null,
        error: null,
        prepared: null,
        canRetry: false,
        canSaveAnyway: false,
        loadProgress: null,
      })
      try {
        const prepared = await prepareImage(file)
        if (runIdRef.current !== runId) return
        const nextPreviewUrl = URL.createObjectURL(prepared.blob)
        previewUrlRef.current = nextPreviewUrl
        const next: RecognitionState = {
          phase: 'loading',
          previewUrl: nextPreviewUrl,
          error: null,
          prepared,
          canRetry: false,
          canSaveAnyway: false,
          loadProgress: null,
        }
        setRecognition(next)
        await detectAndSave(prepared, runId)
      } catch (error) {
        if (runIdRef.current !== runId) return
        console.error('Image preparation failed', error)
        setRecognition((prev) => ({
          phase: 'error',
          previewUrl: prev?.previewUrl ?? null,
          error: errorMessage(error),
          prepared: prev?.prepared ?? null,
          canRetry: false,
          canSaveAnyway: false,
          loadProgress: null,
        }))
      }
    },
    [detectAndSave, dropPreview],
  )

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void handleFile(file)
  }

  const handleCancel = () => {
    if (recognition?.phase === 'saving') return
    runIdRef.current += 1
    dropPreview()
    setRecognition(null)
  }

  const handleRetry = () => {
    if (!recognition?.prepared || !recognition.previewUrl) return
    const runId = ++runIdRef.current
    setRecognition({ ...recognition, phase: 'loading', error: null, canRetry: false, canSaveAnyway: false, loadProgress: null })
    void detectAndSave(recognition.prepared, runId)
  }

  const handleSaveAnyway = async () => {
    if (!recognition?.prepared) return
    const runId = ++runIdRef.current
    const prepared = recognition.prepared
    setRecognition({ ...recognition, phase: 'saving', error: null, canRetry: false, canSaveAnyway: false, loadProgress: null })
    try {
      await savePhotoAndGo(prepared, [], runId)
    } catch (error) {
      if (runIdRef.current !== runId) return
      setRecognition((prev) =>
        prev
          ? { ...prev, phase: 'error', error: errorMessage(error), canRetry: false, canSaveAnyway: false, loadProgress: null }
          : prev,
      )
    }
  }

  return (
    <div className="page home-page">
      <header className="home-top">
        <Brand />
        <Link to="/widget" className="widget-shortcut" aria-label="桌面小组件">
          <LayoutGrid size={16} aria-hidden="true" />
          <span>小组件</span>
        </Link>
      </header>

      <section className="home-hero" aria-labelledby="home-headline">
        <div className="home-stats" aria-label="学习统计">
          <span>
            <b>{photos.length}</b> 张照片
          </span>
          <i aria-hidden="true">·</i>
          <span>
            <b>{wordCount}</b> 个词
          </span>
          <i aria-hidden="true">·</i>
          <span>
            今天该复习 <b>{dueCount}</b> 个
          </span>
        </div>

        <div className="home-headline-wrap">
          <h1 id="home-headline" className="home-headline">
            <span>See it.</span>
            <span>Snap it.</span>
            <span className="home-headline-accent">
              Say it.
              <svg viewBox="0 0 176 14" fill="none" aria-hidden="true" preserveAspectRatio="none">
                <path d="M3 10.5C39 2.5 84 2 173 8.5" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <div className="home-hero-badge" aria-hidden="true">
            <span className="home-hero-badge-top">拍照学英语</span>
            <Camera size={22} strokeWidth={1.9} />
            <span className="home-hero-badge-bottom">不用背单词表</span>
          </div>
        </div>

        <p className="home-sub">
          看见什么，拍什么。让英语和眼前的世界
          <br />
          连在一起，而不是停在单词表里。
        </p>

        <div className="home-actions">
          <button
            type="button"
            className="btn btn-primary home-btn home-btn--camera"
            onClick={() => cameraInputRef.current?.click()}
            data-testid="capture-button"
          >
            <span className="home-btn-icon">
              <Camera size={22} strokeWidth={2.2} aria-hidden="true" />
            </span>
            拍照
          </button>
          <button
            type="button"
            className="btn btn-dark-outline home-btn"
            onClick={() => galleryInputRef.current?.click()}
            data-testid="gallery-button"
          >
            <ImagePlus size={20} strokeWidth={2} aria-hidden="true" />
            选照片
          </button>
        </div>

        <p className="home-privacy">
          <ShieldCheck size={14} aria-hidden="true" />
          本地识别，照片只保存在这台设备上
        </p>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="file-input"
          onChange={handleInputChange}
          data-testid="camera-input"
          aria-label="拍照上传"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="file-input"
          onChange={handleInputChange}
          data-testid="gallery-input"
          aria-label="从相册选择照片"
        />
      </section>

      <section className="home-photos" aria-labelledby="home-photos-title">
        <div className="section-head">
          <h2 id="home-photos-title">全部照片</h2>
          {photos.length > 0 && (
            <Link to="/photos" className="section-link">
              共 {photos.length} 张 <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>

        {photos.length === 0 ? (
          <div className="empty-home">
            <EmptySceneIllustration className="empty-illustration" />
            <h3>第一张照片，从身边开始</h3>
            <p>桌面、书架、窗台、餐桌……看到什么就拍什么。AI 会认出画面里的物体，把英文标签贴在它们身上。</p>
            <button
              type="button"
              className="btn btn-primary btn-wide"
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera size={19} aria-hidden="true" />
              拍下第一张
            </button>
            <span className="empty-hint">拍完马上就能在照片上看到英文单词</span>
          </div>
        ) : (
          <>
            <div className="photo-grid">
              {recentPhotos.map((photo, index) => (
                <PhotoCard key={photo.id} photo={photo} index={index} eager={index < 2} />
              ))}
            </div>
            {photos.length > recentPhotos.length && (
              <Link to="/photos" className="btn btn-dark-outline btn-wide home-more">
                查看全部 {photos.length} 张照片
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            )}
          </>
        )}
      </section>

      <Link to="/widget" className="widget-promo" aria-label="打开桌面小组件">
        <div className="widget-promo-copy">
          <span className="eyebrow eyebrow--dark">DESKTOP WIDGET</span>
          <h3>
            把复习提醒，
            <br />
            放到桌面上。
          </h3>
          <p>小、中、大三种尺寸，一眼就知道今天该复习几个词。</p>
          <span className="widget-promo-link">
            打开小组件 <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </div>
        <div className="widget-promo-visual" aria-hidden="true">
          <div className="mini-widget">
            <span className="mini-widget-brand">SnapWords</span>
            <span className="mini-widget-label">今天该复习</span>
            <span className="mini-widget-num">
              {dueCount}
              <small>个词</small>
            </span>
            <span className="mini-widget-sub">
              {wordCount} 个词 · {photos.length} 张照片
            </span>
          </div>
          <span className="mini-star">
            <Star size={17} fill="currentColor" />
          </span>
        </div>
      </Link>

      <RecognitionOverlay
        open={Boolean(recognition)}
        phase={recognition?.phase ?? 'preparing'}
        previewUrl={recognition?.previewUrl ?? null}
        error={recognition?.error ?? null}
        canRetry={recognition?.canRetry ?? false}
        canSaveAnyway={recognition?.canSaveAnyway ?? false}
        loadProgress={recognition?.loadProgress ?? null}
        onCancel={handleCancel}
        onRetry={handleRetry}
        onSaveAnyway={() => void handleSaveAnyway()}
      />
    </div>
  )
}
