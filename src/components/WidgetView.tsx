import type { ReactNode } from 'react'
import { ArrowUpRight, Camera } from 'lucide-react'
import { formatDate } from '../lib/words'
import type { WidgetData, WidgetSize } from '../lib/widget'

interface WidgetViewProps {
  size: WidgetSize
  data: WidgetData
  onOpen?: () => void
}

function WidgetBrand() {
  return (
    <span className="w-brand">
      <span className="w-brand-mark">S</span>
      <span className="w-brand-name">
        Snap<em>Words</em>
      </span>
    </span>
  )
}

function WidgetDecor() {
  return (
    <>
      <span className="w-glow" aria-hidden="true" />
      <span className="w-orbit w-orbit--one" aria-hidden="true" />
      <span className="w-orbit w-orbit--two" aria-hidden="true" />
      <span className="w-dots" aria-hidden="true" />
    </>
  )
}

function WidgetPhoto({ data, size }: { data: WidgetData; size: 'medium' | 'large' }) {
  if (!data.latest) {
    return (
      <div className={`w-photo w-photo--${size} w-photo--empty`}>
        <span className="w-photo-empty-icon">
          <Camera aria-hidden="true" />
        </span>
        <b>最新照片会出现在这里</b>
        <span>拍下一张身边的东西，开始你的场景单词书。</span>
      </div>
    )
  }
  return (
    <div className={`w-photo w-photo--${size}`}>
      <img src={data.latest.thumb} alt="" draggable={false} />
      <span className="w-photo-shade" aria-hidden="true" />
      <span className="w-photo-tag">最新照片</span>
      <div className="w-photo-caption">
        <b>{data.latest.title}</b>
        <span>
          {data.latest.wordCount} 个词 · {formatDate(data.latest.createdAt)}
        </span>
      </div>
    </div>
  )
}

function WidgetHeadline({ data, size }: { data: WidgetData; size: WidgetSize }) {
  return (
    <h2 className={`w-headline w-headline--${size}`}>
      <span className="w-headline-label">今天该复习</span>
      <span className="w-due-line">
        <b>{data.dueCount}</b>
        <em>个词</em>
      </span>
    </h2>
  )
}

export function WidgetView({ size, data, onOpen }: WidgetViewProps) {
  const label = `SnapWords 小组件：今天该复习 ${data.dueCount} 个词，共 ${data.wordCount} 个词、${data.photoCount} 张照片`

  let content: ReactNode
  if (size === 'small') {
    content = (
      <div className="desktop-widget desktop-widget--small">
        <WidgetDecor />
        <div className="w-top">
          <WidgetBrand />
          <span className="w-arrow" aria-hidden="true">
            <ArrowUpRight />
          </span>
        </div>
        <div className="w-small-center">
          <span className="w-kicker">TODAY'S REVIEW</span>
          <WidgetHeadline data={data} size="small" />
        </div>
        <div className="w-foot">
          <span>
            <b>{data.wordCount}</b> 个词 <i aria-hidden="true">·</i> <b>{data.photoCount}</b> 张照片
          </span>
          <span className="w-dot-pulse" aria-hidden="true" />
        </div>
      </div>
    )
  } else if (size === 'medium') {
    content = (
      <div className="desktop-widget desktop-widget--medium">
        <WidgetDecor />
        <div className="w-medium-copy">
          <div className="w-top">
            <WidgetBrand />
            <span className="w-kicker">TODAY'S REVIEW</span>
          </div>
          <WidgetHeadline data={data} size="medium" />
          <div className="w-foot">
            <span>
              <b>{data.wordCount}</b> 个词 <i aria-hidden="true">·</i> <b>{data.photoCount}</b> 张照片
            </span>
            <span className="w-dot-pulse" aria-hidden="true" />
          </div>
        </div>
        <WidgetPhoto data={data} size="medium" />
      </div>
    )
  } else {
    content = (
      <div className="desktop-widget desktop-widget--large">
        <WidgetDecor />
        <div className="w-large-copy">
          <div className="w-top">
            <WidgetBrand />
            <span className="w-kicker">TODAY'S REVIEW</span>
          </div>
          <div className="w-large-main">
            <WidgetHeadline data={data} size="large" />
            <div className="w-large-side">
              <span className="w-totals-line">
                <b>{data.wordCount}</b> 个词 <i aria-hidden="true">·</i> <b>{data.photoCount}</b> 张照片
              </span>
              {data.nextReviewText && <span className="w-next-line">下一次复习：{data.nextReviewText}</span>}
            </div>
          </div>
        </div>
        <WidgetPhoto data={data} size="large" />
      </div>
    )
  }

  const shellClass = `widget-shell widget-shell--${size}`
  if (onOpen) {
    return (
      <div className={shellClass}>
        <div
          role="button"
          tabIndex={0}
          className="desktop-widget-button"
          onClick={onOpen}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onOpen()
            }
          }}
          aria-label={label}
        >
          {content}
        </div>
      </div>
    )
  }
  return (
    <div className={shellClass} role="img" aria-label={label}>
      {content}
    </div>
  )
}
