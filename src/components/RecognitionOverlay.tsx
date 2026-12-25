import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { ImageOff, LoaderCircle, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react'
import { Brand } from './Brand'

export type RecognitionPhase = 'preparing' | 'loading' | 'scanning' | 'saving' | 'error'

interface RecognitionOverlayProps {
  open: boolean
  phase: RecognitionPhase
  previewUrl: string | null
  error: string | null
  canRetry: boolean
  canSaveAnyway: boolean
  loadProgress: number | null
  onCancel: () => void
  onRetry: () => void
  onSaveAnyway: () => void
}

const COPY: Record<Exclude<RecognitionPhase, 'error'>, { title: string; desc: string }> = {
  preparing: { title: '正在打开照片…', desc: '马上就好，先让照片准备好。' },
  loading: {
    title: '正在准备增强识别模型…',
    desc: '首次使用需要下载约 190MB 的模型并初始化；下载一次后会缓存在本机。',
  },
  scanning: {
    title: '正在理解画面里的物品…',
    desc: '增强识别会仔细分辨食物、餐具和日常物品。手机首次加载模型后可能需要 1–3 分钟，请保持页面打开。',
  },
  saving: { title: '正在整理单词卡…', desc: '把单词、音标和例句收进你的照片里。' },
}

const STEPS = ['读取照片', 'AI 识别', '生成单词']

export function RecognitionOverlay({
  open,
  phase,
  previewUrl,
  error,
  canRetry,
  canSaveAnyway,
  loadProgress,
  onCancel,
  onRetry,
  onSaveAnyway,
}: RecognitionOverlayProps) {
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  if (!open) return null

  const activeStep = phase === 'preparing' || phase === 'loading' ? 0 : phase === 'scanning' ? 1 : 2
  const copy = phase === 'error' ? null : COPY[phase]
  const working = phase !== 'error'
  const downloading = phase === 'loading' && loadProgress !== null && loadProgress < 100
  const initializing = phase === 'loading' && loadProgress !== null && loadProgress >= 100
  const loadingTitle = downloading
    ? '正在下载增强识别模型…'
    : initializing
      ? '正在初始化识别模型…'
      : copy?.title
  const loadingDesc = downloading
    ? `首次使用需要下载约 190MB 的模型，当前 ${loadProgress}%。照片只在本机处理，下载一次后会缓存。`
    : initializing
      ? '模型已下载完成，正在本地加载运行环境；首次在手机上可能需要 1–2 分钟，请保持页面打开。'
      : copy?.desc

  return createPortal(
    <div className="recognition-backdrop">
      <section className="recognition" role="dialog" aria-modal="true" aria-label="识别照片">
        <header className="recognition-head">
          <Brand />
          <button type="button" className="icon-btn icon-btn--glass" onClick={onCancel} aria-label="取消识别">
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <div className="recognition-body">
          <div className={`scan-stage ${phase === 'error' ? 'is-error' : ''}`}>
            {previewUrl ? (
              <img src={previewUrl} alt="待识别的照片预览" className="scan-image" draggable={false} />
            ) : (
              <div className="scan-placeholder">
                <LoaderCircle size={30} className="spin" aria-hidden="true" />
              </div>
            )}

            {working && (
              <div className="scan-overlay" aria-hidden="true">
                <span className="scan-corner scan-corner--tl" />
                <span className="scan-corner scan-corner--tr" />
                <span className="scan-corner scan-corner--bl" />
                <span className="scan-corner scan-corner--br" />
                <div className="scan-grid" />
                <div className="scan-beam" />
                <span className="scan-chip scan-chip--one">
                  <Sparkles size={12} /> cup
                </span>
                <span className="scan-chip scan-chip--two">plant</span>
                <span className="scan-chip scan-chip--three">book</span>
              </div>
            )}

            {phase === 'error' && (
              <div className="scan-error-veil">
                <span className="scan-error-icon">
                  <ImageOff size={26} aria-hidden="true" />
                </span>
              </div>
            )}
          </div>

          {copy ? (
            <>
              <div className="recognition-copy">
                <p className="eyebrow">AI SCANNING</p>
                <h1>{loadingTitle}</h1>
                <p>{loadingDesc}</p>
              </div>
              {downloading && (
                <div
                  className="model-progress"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={loadProgress ?? 0}
                  aria-label="识别模型加载进度"
                >
                  <span style={{ width: `${Math.max(2, Math.min(100, loadProgress ?? 0))}%` }} />
                </div>
              )}
              <ol className="scan-steps" aria-label="识别进度">
                {STEPS.map((step, index) => (
                  <li
                    key={step}
                    className={`scan-step ${index < activeStep ? 'is-done' : ''} ${index === activeStep ? 'is-active' : ''}`}
                  >
                    <span className="scan-step-index">{index < activeStep ? '✓' : index + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <div className="recognition-error">
              <p className="eyebrow">OOPS</p>
              <h1>这次没有识别成功</h1>
              <p>{error ?? '识别过程出了点小问题，可以再试一次。'}</p>
              <div className="recognition-error-actions">
                {canRetry && (
                  <button type="button" className="btn btn-primary" onClick={onRetry}>
                    <RefreshCw size={17} aria-hidden="true" />
                    再试一次
                  </button>
                )}
                {canSaveAnyway && (
                  <button type="button" className="btn btn-dark-outline" onClick={onSaveAnyway}>
                    先保存照片
                  </button>
                )}
                <button type="button" className="btn btn-text" onClick={onCancel}>
                  换一张照片
                </button>
              </div>
              <p className="recognition-error-tip">保存后也可以在照片里手动添加单词。</p>
            </div>
          )}
        </div>

        <footer className="recognition-foot">
          <ShieldCheck size={15} aria-hidden="true" />
          <span>照片只在你的设备上识别和保存，不会上传到服务器</span>
        </footer>
      </section>
    </div>,
    document.body,
  )
}
