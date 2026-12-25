import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Box, WordEntry } from '../types'
import { SpeakButton } from './SpeakButton'

export type AnnotationMode = 'cards' | 'dots'

interface AnnotatedPhotoProps {
  imageSrc: string
  words: WordEntry[]
  imageWidth: number
  imageHeight: number
  mode: AnnotationMode
  onPickWord?: (wordId: string) => void
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

interface Annotation {
  key: string
  wordId: string
  text: string
  ipa: string
  box: Box
}

interface PlacedLabel {
  annotation: Annotation
  rect: Rect
  anchorX: number
  anchorY: number
  endX: number
  endY: number
}

interface LabelMetrics {
  height: number
  minWidth: number
  maxWidth: number
  /** 标签里除文字之外占用的宽度：左内边距 + 右内边距 + 间距 + 喇叭 */
  chromeWidth: number
  textFont: string
  ipaFont: string
  textCharWidth: number
  ipaCharWidth: number
}

const LABEL_METRICS: Record<'normal' | 'compact', LabelMetrics> = {
  normal: {
    height: 44,
    minWidth: 92,
    maxWidth: 178,
    chromeWidth: 45,
    textFont: '800 12.5px "Manrope Variable", "Manrope", "Segoe UI", sans-serif',
    ipaFont: '600 9.5px "Manrope Variable", "Manrope", "Segoe UI", sans-serif',
    textCharWidth: 7.6,
    ipaCharWidth: 5.2,
  },
  compact: {
    height: 38,
    minWidth: 82,
    maxWidth: 164,
    chromeWidth: 38,
    textFont: '800 11.5px "Manrope Variable", "Manrope", "Segoe UI", sans-serif',
    ipaFont: '600 8.5px "Manrope Variable", "Manrope", "Segoe UI", sans-serif',
    textCharWidth: 7,
    ipaCharWidth: 4.8,
  },
}
const COMPACT_THRESHOLD = 7
const EDGE_PADDING = 7
const LABEL_GAP = 19

const V_OFFSETS = [0, -24, 24, -48, 48, -72, 72, -96, 96, -120, 120]
const H_OFFSETS = [0, -28, 28, -56, 56]

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function overlapArea(a: Rect, b: Rect): number {
  const x1 = Math.max(a.x, b.x)
  const y1 = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.w, b.x + b.w)
  const y2 = Math.min(a.y + a.h, b.y + b.h)
  return Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
}

function clampToStage(rect: Rect, stageW: number, stageH: number): Rect {
  return {
    w: rect.w,
    h: rect.h,
    x: clamp(rect.x, EDGE_PADDING, Math.max(EDGE_PADDING, stageW - EDGE_PADDING - rect.w)),
    y: clamp(rect.y, EDGE_PADDING, Math.max(EDGE_PADDING, stageH - EDGE_PADDING - rect.h)),
  }
}

function connectorEndpoint(ax: number, ay: number, rect: Rect): { x: number; y: number } {
  const inX = ax >= rect.x && ax <= rect.x + rect.w
  const inY = ay >= rect.y && ay <= rect.y + rect.h
  if (!inX || !inY) {
    return {
      x: clamp(ax, rect.x, rect.x + rect.w),
      y: clamp(ay, rect.y, rect.y + rect.h),
    }
  }
  // 罕见情况：锚点被边界夹进了标签内部，连到最近那条边的中点
  const distances = [
    { d: ax - rect.x, point: { x: rect.x, y: ay } },
    { d: rect.x + rect.w - ax, point: { x: rect.x + rect.w, y: ay } },
    { d: ay - rect.y, point: { x: ax, y: rect.y } },
    { d: rect.y + rect.h - ay, point: { x: ax, y: rect.y + rect.h } },
  ]
  distances.sort((a, b) => a.d - b.d)
  return distances[0].point
}

export function AnnotatedPhoto({
  imageSrc,
  words,
  imageWidth,
  imageHeight,
  mode,
  onPickWord,
}: AnnotatedPhotoProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState({ w: 0, h: 0 })
  const [loaded, setLoaded] = useState(false)
  const [fontsReady, setFontsReady] = useState(false)
  const [revealedKey, setRevealedKey] = useState<string | null>(null)

  useLayoutEffect(() => {
    const node = frameRef.current
    if (!node) return
    const update = () => {
      const rect = node.getBoundingClientRect()
      setStage((prev) => {
        const w = Math.round(rect.width)
        const h = Math.round(rect.height)
        if (prev.w === w && prev.h === h) return prev
        return { w, h }
      })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let alive = true
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (alive) setFontsReady(true)
      })
    } else {
      setFontsReady(true)
    }
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    setRevealedKey(null)
  }, [mode])

  const annotations = useMemo<Annotation[]>(() => {
    const list: Annotation[] = []
    for (const word of words) {
      word.boxes.forEach((box, index) => {
        list.push({
          key: `${word.id}:${index}`,
          wordId: word.id,
          text: word.text,
          ipa: word.ipa,
          box,
        })
      })
    }
    return list
  }, [words])

  // 标注很多时使用更紧凑的标签，给“所有标签都不重叠”留出空间
  const compactLabels = annotations.length >= COMPACT_THRESHOLD

  const placed = useMemo<PlacedLabel[]>(() => {
    const W = stage.w
    const H = stage.h
    if (!W || !H || annotations.length === 0) return []
    const dense = annotations.length >= COMPACT_THRESHOLD
    const metrics = dense ? LABEL_METRICS.compact : LABEL_METRICS.normal
    const gap = dense ? 12 : LABEL_GAP

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const maxLabelW = Math.max(72, Math.min(metrics.maxWidth, W - EDGE_PADDING * 2))

    const prepared = annotations
      .map((annotation) => {
        const anchorX = annotation.box.ax ?? annotation.box.x + annotation.box.w / 2
        const anchorY = annotation.box.ay ?? annotation.box.y + annotation.box.h / 2
        const ax = clamp(anchorX * W, 9, W - 9)
        const ay = clamp(anchorY * H, 9, H - 9)
        let textW = annotation.text.length * metrics.textCharWidth + 8
        let ipaW = annotation.ipa.length * metrics.ipaCharWidth + 4
        if (ctx) {
          // 必须和 CSS 的字重一致，并留一点余量，否则长词会被省略号截断
          ctx.font = metrics.textFont
          textW = ctx.measureText(annotation.text).width + 8
          ctx.font = metrics.ipaFont
          ipaW = ctx.measureText(annotation.ipa).width + 4
        }
        const width = Math.min(maxLabelW, Math.max(metrics.minWidth, metrics.chromeWidth + Math.max(textW, ipaW)))
        return { annotation, ax, ay, w: Math.round(width), h: metrics.height }
      })

    // 密集排版时先放更宽的标签，更容易在有限空间里排下全部标签
    if (dense) {
      prepared.sort((a, b) => b.w - a.w || a.ay - b.ay || a.ax - b.ax)
    } else {
      prepared.sort((a, b) => a.ay - b.ay || a.ax - b.ax)
    }

    const anchors = prepared.map((p) => ({ x: p.ax, y: p.ay }))
    const result: PlacedLabel[] = []
    const placedRects: Rect[] = []

    for (const item of prepared) {
      const rawCandidates: Rect[] = []
      for (const sideGap of [gap, gap + 50, gap + 100]) {
        for (const offset of V_OFFSETS) {
          rawCandidates.push({ x: item.ax + sideGap, y: item.ay - item.h / 2 + offset, w: item.w, h: item.h })
          rawCandidates.push({ x: item.ax - sideGap - item.w, y: item.ay - item.h / 2 + offset, w: item.w, h: item.h })
        }
      }
      for (const sideGap of [gap, gap + 38, gap + 76]) {
        for (const offset of H_OFFSETS) {
          rawCandidates.push({ x: item.ax - item.w / 2 + offset, y: item.ay + sideGap, w: item.w, h: item.h })
          rawCandidates.push({ x: item.ax - item.w / 2 + offset, y: item.ay - sideGap - item.h, w: item.w, h: item.h })
        }
      }
      // 兜底：在整张照片范围内按网格搜索位置。标注密集时仅靠锚点附近的候选
      // 可能找不到不重叠的位置，网格搜索能保证只要空间允许就一定放得下。
      const gridStep = dense ? 4 : 16
      const maxX = Math.max(EDGE_PADDING, W - EDGE_PADDING - item.w)
      const maxY = Math.max(EDGE_PADDING, H - EDGE_PADDING - item.h)
      for (let gy = EDGE_PADDING; gy <= maxY; gy += gridStep) {
        for (let gx = EDGE_PADDING; gx <= maxX; gx += gridStep) {
          rawCandidates.push({ x: gx, y: gy, w: item.w, h: item.h })
        }
      }
      rawCandidates.push({ x: maxX, y: maxY, w: item.w, h: item.h })

      let best: { rect: Rect; cost: number } | null = null
      const seen = new Set<string>()
      for (const raw of rawCandidates) {
        const rect = clampToStage(raw, W, H)
        const signature = `${Math.round(rect.x)}:${Math.round(rect.y)}`
        if (seen.has(signature)) continue
        seen.add(signature)

        let collision = 0
        const collisionPad = dense ? 2 : 3
        for (const other of placedRects) {
          collision += overlapArea(rect, {
            x: other.x - collisionPad,
            y: other.y - collisionPad,
            w: other.w + collisionPad * 2,
            h: other.h + collisionPad * 2,
          })
        }
        let coveredAnchors = 0
        for (const anchor of anchors) {
          if (
            anchor.x > rect.x - 5 &&
            anchor.x < rect.x + rect.w + 5 &&
            anchor.y > rect.y - 5 &&
            anchor.y < rect.y + rect.h + 5
          ) {
            coveredAnchors += 1
          }
        }
        const centerDistance = Math.hypot(rect.x + rect.w / 2 - item.ax, rect.y + rect.h / 2 - item.ay)
        // 标签不重叠是第一优先级；其次才是不遮挡圆点、尽量靠近物体
        const cost = collision * 4000 + coveredAnchors * 420 + centerDistance
        if (!best || cost < best.cost) best = { rect, cost }
      }

      if (!best) continue
      placedRects.push(best.rect)
      const endpoint = connectorEndpoint(item.ax, item.ay, best.rect)
      result.push({
        annotation: item.annotation,
        rect: best.rect,
        anchorX: item.ax,
        anchorY: item.ay,
        endX: endpoint.x,
        endY: endpoint.y,
      })
      // 保证每个标注都能生成
    }
    return result
  }, [annotations, stage.w, stage.h, fontsReady])

  const showAnnotations = loaded && stage.w > 0 && stage.h > 0

  return (
    <div
      ref={frameRef}
      className={`photo-frame ${loaded ? 'is-loaded' : ''}`}
      style={loaded ? undefined : { width: '100%', aspectRatio: `${imageWidth} / ${imageHeight}` }}
      onClick={() => {
        if (mode === 'dots' && revealedKey) setRevealedKey(null)
      }}
    >
      <img
        src={imageSrc}
        alt=""
        className="photo-frame-img"
        draggable={false}
        onLoad={() => setLoaded(true)}
      />

      {showAnnotations && (
        <>
          <svg
            className="ann-lines"
            width={stage.w}
            height={stage.h}
            viewBox={`0 0 ${stage.w} ${stage.h}`}
            aria-hidden="true"
          >
            {placed.map((item) => {
              const visible = mode === 'cards' || revealedKey === item.annotation.key
              if (!visible) return null
              return (
                <g key={item.annotation.key} className="ann-line-group">
                  <line
                    x1={item.anchorX}
                    y1={item.anchorY}
                    x2={item.endX}
                    y2={item.endY}
                    className="ann-line-shadow"
                  />
                  <line
                    x1={item.anchorX}
                    y1={item.anchorY}
                    x2={item.endX}
                    y2={item.endY}
                    className="ann-line"
                  />
                </g>
              )
            })}
          </svg>

          {placed.map((item) => {
            const { annotation } = item
            const labelVisible = mode === 'cards' || revealedKey === annotation.key
            const dotActive = mode === 'dots' && revealedKey === annotation.key
            return (
              <div key={annotation.key}>
                {labelVisible && (
                  <div
                    className={`ann-label ${mode === 'dots' ? 'is-revealed' : ''} ${compactLabels ? 'is-compact' : ''}`}
                    style={{
                      left: item.rect.x,
                      top: item.rect.y,
                      width: item.rect.w,
                      height: item.rect.h,
                    }}
                    onClick={(event) => {
                      event.stopPropagation()
                      if (mode === 'cards') onPickWord?.(annotation.wordId)
                    }}
                    role={mode === 'cards' ? 'button' : undefined}
                    tabIndex={mode === 'cards' ? 0 : undefined}
                    onKeyDown={(event) => {
                      if (mode === 'cards' && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault()
                        onPickWord?.(annotation.wordId)
                      }
                    }}
                    aria-label={mode === 'cards' ? `${annotation.text}，查看单词卡` : undefined}
                  >
                    <span className="ann-label-text">
                      <span className="ann-text-en">{annotation.text}</span>
                      <span className="ann-text-ipa">{annotation.ipa}</span>
                    </span>
                    <SpeakButton text={annotation.text} variant="yellow" size="xs" />
                  </div>
                )}
                <button
                  type="button"
                  className={`ann-dot ${dotActive ? 'is-active' : ''}`}
                  style={{ left: item.anchorX, top: item.anchorY }}
                  aria-label={
                    mode === 'dots'
                      ? dotActive
                        ? `收起 ${annotation.text} 的答案`
                        : `点这里看 ${annotation.text} 的答案`
                      : `查看 ${annotation.text} 的单词卡`
                  }
                  aria-pressed={mode === 'dots' ? dotActive : undefined}
                  onClick={(event) => {
                    event.stopPropagation()
                    if (mode === 'dots') {
                      setRevealedKey((prev) => (prev === annotation.key ? null : annotation.key))
                    } else {
                      onPickWord?.(annotation.wordId)
                    }
                  }}
                >
                  <span className="ann-dot-core" />
                </button>
              </div>
            )
          })}
        </>
      )}

      {!loaded && <div className="photo-frame-loading" aria-hidden="true" />}
    </div>
  )
}
