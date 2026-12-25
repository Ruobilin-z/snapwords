import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Copy,
  ExternalLink,
  MonitorSmartphone,
  Pin,
  RectangleHorizontal,
  Square,
  StickyNote,
  Check,
  type LucideIcon,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { WidgetView } from '../components/WidgetView'
import { computeWidgetData, type WidgetSize } from '../lib/widget'

interface SizeOption {
  size: WidgetSize
  label: string
  caption: string
  hint: string
  icon: LucideIcon
}

const SIZE_OPTIONS: SizeOption[] = [
  { size: 'small', label: '小号', caption: '数字 + 统计', hint: '2 × 2', icon: Square },
  { size: 'medium', label: '中号', caption: '加最新照片', hint: '4 × 2', icon: RectangleHorizontal },
  { size: 'large', label: '大号', caption: '大照片 + 排期', hint: '4 × 4', icon: StickyNote },
]

export function WidgetStudioPage() {
  const { photos, toast } = useApp()
  const [size, setSize] = useState<WidgetSize>('medium')
  const [copied, setCopied] = useState(false)
  const data = useMemo(() => computeWidgetData(photos, Date.now()), [photos])
  const active = SIZE_OPTIONS.find((option) => option.size === size) ?? SIZE_OPTIONS[1]

  const widgetUrl = (targetSize: WidgetSize = size) =>
    new URL(`widget.html?size=${targetSize}`, window.location.href).href

  const openWidget = () => {
    const dims =
      size === 'small'
        ? { w: 420, h: 470 }
        : size === 'medium'
          ? { w: 800, h: 520 }
          : { w: 800, h: 700 }
    const left = Math.max(0, Math.round((window.screen.availWidth - dims.w) / 2))
    const top = Math.max(0, Math.round((window.screen.availHeight - dims.h) / 2))
    const win = window.open(
      widgetUrl(),
      `snapwords-widget-${size}`,
      `popup=yes,width=${dims.w},height=${dims.h},left=${left},top=${top}`,
    )
    if (!win) {
      toast('浏览器拦截了新窗口，请允许弹出窗口后再试一次。', 'warn')
      return
    }
    toast('小组件已在新窗口打开', 'success')
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(widgetUrl())
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
      toast('小组件链接已复制', 'success')
    } catch {
      toast('复制失败了，请检查浏览器的剪贴板权限。', 'warn')
    }
  }

  return (
    <div className="page widget-studio-page">
      <header className="studio-top">
        <Link to="/" className="icon-btn icon-btn--glass" aria-label="返回首页">
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <span className="detail-top-label">DESKTOP WIDGET</span>
        <span className="icon-btn-placeholder" />
      </header>

      <div className="studio-heading">
        <p className="eyebrow">ON YOUR DESKTOP</p>
        <h1 className="page-title">Pick a widget.</h1>
        <p className="page-subtitle">把「今天该复习」放到桌面上，抬眼就能看见。</p>
      </div>

      <div className="widget-size-tabs" role="tablist" aria-label="小组件尺寸">
        {SIZE_OPTIONS.map((option) => {
          const Icon = option.icon
          const selected = option.size === size
          return (
            <button
              key={option.size}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`widget-size-tab ${selected ? 'is-active' : ''}`}
              onClick={() => setSize(option.size)}
              data-testid={`widget-size-${option.size}`}
            >
              <span className="widget-size-icon">
                <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span className="widget-size-copy">
                <b>
                  {option.label} <em>{option.hint}</em>
                </b>
                <span>{option.caption}</span>
              </span>
              {selected && (
                <span className="widget-size-check" aria-hidden="true">
                  <Check size={13} strokeWidth={3} />
                </span>
              )}
            </button>
          )
        })}
      </div>

      <section className="widget-preview-panel" aria-label="小组件实时预览">
        <div className="widget-preview-head">
          <span className="widget-preview-live">
            <i aria-hidden="true" />
            实时预览 · {active.label}
          </span>
          <span className="widget-preview-caption">{active.caption}</span>
        </div>
        <div className={`widget-preview-stage widget-preview-stage--${size}`}>
          <WidgetView size={size} data={data} />
        </div>
      </section>

      <div className="studio-actions">
        <button type="button" className="btn btn-primary btn-wide" onClick={openWidget} data-testid="open-widget">
          <ExternalLink size={18} aria-hidden="true" />
          在新窗口打开小组件
        </button>
        <button type="button" className="btn btn-dark-outline btn-wide" onClick={() => void copyLink()}>
          {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          {copied ? '链接已复制' : '复制小组件链接'}
        </button>
      </div>

      <div className="studio-notes">
        <div className="studio-note">
          <span className="studio-note-icon">
            <MonitorSmartphone size={20} aria-hidden="true" />
          </span>
          <div>
            <b>会自动同步</b>
            <p>小组件读取这台设备上的学习记录。拍完照、收藏或复习后，它会实时刷新。</p>
          </div>
        </div>
        <div className="studio-note">
          <span className="studio-note-icon">
            <Pin size={20} aria-hidden="true" />
          </span>
          <div>
            <b>放在屏幕一角</b>
            <p>把小组件窗口缩小，放在桌面一侧即可。浏览器不允许网页直接添加系统级桌面小组件，所以它以一个独立小窗呈现。</p>
          </div>
        </div>
      </div>

      <p className="studio-foot">在小组件上点一下，就会打开 SnapWords 主应用。</p>
    </div>
  )
}
