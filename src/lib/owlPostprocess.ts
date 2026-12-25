import { PROMPT_GROUPS, type DetectionGroup } from '../data/detectionVocab'
import type { Box } from '../types'

export interface RawDetection {
  label: string
  score: number
  box: { xmin: number; ymin: number; xmax: number; ymax: number }
}

export interface SelectedDetection {
  word: string
  /** 原始置信度，用于排序和展示 */
  score: number
  /** 加上标签先验后的排序分 */
  rankScore: number
  box: Box
  container: boolean
}

export interface SelectOptions {
  threshold?: number
  iouThreshold?: number
  maxWords?: number
  maxAnnotations?: number
  maxBoxesPerWord?: number
}

const promptIndex = new Map<string, DetectionGroup>()
for (const { prompt, group } of PROMPT_GROUPS) {
  promptIndex.set(prompt.toLowerCase(), group)
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x)
  const y1 = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.w, b.x + b.w)
  const y2 = Math.min(a.y + a.h, b.y + b.h)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  if (inter <= 0) return 0
  return inter / (a.w * a.h + b.w * b.h - inter)
}

function intersectionOverSmaller(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x)
  const y1 = Math.max(a.y, b.y)
  const x2 = Math.min(a.x + a.w, b.x + b.w)
  const y2 = Math.min(a.y + a.h, b.y + b.h)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  if (inter <= 0) return 0
  return inter / Math.min(a.w * a.h, b.w * b.h)
}

function pointInBox(px: number, py: number, box: Box, pad = 0): boolean {
  return px >= box.x - pad && px <= box.x + box.w + pad && py >= box.y - pad && py <= box.y + box.h + pad
}

function distancePointToBox(px: number, py: number, box: Box): number {
  const dx = Math.max(box.x - px, 0, px - (box.x + box.w))
  const dy = Math.max(box.y - py, 0, py - (box.y + box.h))
  return Math.hypot(dx, dy)
}

const PART_OF: Record<string, string[]> = {
  laptop: ['computer', 'keyboard', 'mouse', 'speaker', 'television'],
  computer: ['keyboard', 'mouse', 'speaker'],
  television: ['remote'],
}

interface MappedDetection {
  prompt: string
  word: string
  group: DetectionGroup
  score: number
  box: Box
}

/**
 * 把 OWL-ViT / OWLv2 的原始输出整理成最终的标注：
 * 1. 同义词归并到规范英文词；
 * 2. 加入标签先验后做跨类别 NMS，避免一个物体被贴多个标签；
 * 3. 限制词数、物体数和每个词的框数；
 * 4. 为容器类物体挑选避开内部物品的圆点位置。
 */
export function selectDetections(raw: RawDetection[], options: SelectOptions = {}): SelectedDetection[] {
  const {
    threshold = 0.17,
    iouThreshold = 0.38,
    maxWords = 8,
    maxAnnotations = 10,
    maxBoxesPerWord = 3,
  } = options

  // 先把每条原始检测映射到词与词框，再为同义词互相印证的标签加一点可信度。
  // 例如 desk 照片里的手机同时被 cell phone / smartphone / phone 命中，
  // 它应该比只命中一次的 wallet 更可信。
  const mapped: MappedDetection[] = []
  for (const detection of raw) {
    const prompt = detection.label.trim().toLowerCase()
    const group = promptIndex.get(prompt)
    if (!group) continue
    // Transformers.js 在 percentage:true 时返回的是 0–1 的归一化坐标
    const x1 = clamp01(detection.box.xmin)
    const y1 = clamp01(detection.box.ymin)
    const x2 = clamp01(detection.box.xmax)
    const y2 = clamp01(detection.box.ymax)
    const w = x2 - x1
    const h = y2 - y1
    if (w <= 0 || h <= 0) continue
    const area = w * h
    if (area < 0.0006 || area > 0.9) continue
    if (area > (group.maxArea ?? 0.9)) continue
    if (Math.min(w, h) < 0.015) continue
    if (detection.score < 0.1) continue
    mapped.push({
      prompt,
      word: group.word,
      group,
      score: detection.score,
      box: { x: x1, y: y1, w, h },
    })
  }

  interface Candidate extends SelectedDetection {
    anchorX?: number
    anchorY?: number
  }

  const candidates: Candidate[] = []
  for (const item of mapped) {
    if (item.score < (item.group.minScore ?? 0)) continue
    let support = 0
    for (const other of mapped) {
      if (other === item) continue
      if (other.word !== item.word || other.prompt === item.prompt) continue
      if (other.score < 0.12) continue
      if (iou(other.box, item.box) > 0.5) support += 1
    }
    const supportBonus = Math.min(0.036, 0.012 * support)
    const rankScore = item.score + (item.group.bonus ?? 0) + supportBonus
    if (rankScore < threshold) continue
    candidates.push({
      word: item.word,
      score: item.score,
      rankScore,
      box: item.box,
      container: Boolean(item.group.container),
    })
  }

  candidates.sort((a, b) => b.rankScore - a.rankScore)

  const accepted: SelectedDetection[] = []
  const wordCounts = new Map<string, number>()
  const wordTopScores = new Map<string, number>()

  for (const candidate of candidates) {
    if (accepted.length >= maxAnnotations) break
    if (
      accepted.some(
        (item) =>
          (item.word === candidate.word && intersectionOverSmaller(item.box, candidate.box) > 0.7) ||
          iou(item.box, candidate.box) > iouThreshold,
      )
    ) {
      continue
    }
    // 笔记本电脑、电脑等大件物体的“部件”不重复贴标签：
    // 识别出 laptop 后，不再把它的屏幕/键盘区域另标为 computer / keyboard / mouse 等。
    // 只对明确的部件关系生效，避免把笔记本旁边的杯子也一起压掉。
    if (
      accepted.some((item) => {
        const parts = PART_OF[item.word]
        if (!parts?.includes(candidate.word)) return false
        return (
          iou(item.box, candidate.box) > 0.15 ||
          intersectionOverSmaller(item.box, candidate.box) > 0.45
        )
      })
    ) {
      continue
    }
    const count = wordCounts.get(candidate.word) ?? 0
    if (count >= maxBoxesPerWord) continue
    if (count === 0 && wordCounts.size >= maxWords) continue
    // 同一个词的第二个框通常需要和第一个一样可信；不同实例大小、远近不同，
    // 所以不用简单比例，而是按面积和包含关系判断（见下方 NMS）。
    if (count > 0 && candidate.score < (wordTopScores.get(candidate.word) ?? 0) * 0.7) continue
    wordCounts.set(candidate.word, count + 1)
    if (count === 0) wordTopScores.set(candidate.word, candidate.score)
    accepted.push({
      word: candidate.word,
      score: candidate.score,
      rankScore: candidate.rankScore,
      box: candidate.box,
      container: candidate.container,
    })
  }

  // 决定圆点位置：容器类物体尽量落在没有被其他物体覆盖的空白处
  for (let index = 0; index < accepted.length; index += 1) {
    const item = accepted[index]
    const centerX = item.box.x + item.box.w / 2
    const centerY = item.box.y + item.box.h / 2
    const others = accepted.filter((_, otherIndex) => otherIndex !== index)
    let anchorX = centerX
    let anchorY = centerY

    if (item.container && item.box.w * item.box.h > 0.08 && others.length > 0) {
      let bestScore = -Infinity
      const steps = 20
      for (let gy = 0; gy <= steps; gy += 1) {
        for (let gx = 0; gx <= steps; gx += 1) {
          const px = item.box.x + item.box.w * (0.07 + (0.86 * gx) / steps)
          const py = item.box.y + item.box.h * (0.07 + (0.86 * gy) / steps)
          let covered = false
          let nearestOther = Infinity
          for (const other of others) {
            if (pointInBox(px, py, other.box, 0.014)) {
              covered = true
              break
            }
            nearestOther = Math.min(nearestOther, distancePointToBox(px, py, other.box))
          }
          if (covered) continue
          const edgeDistance = Math.min(
            px - item.box.x,
            item.box.x + item.box.w - px,
            py - item.box.y,
            item.box.y + item.box.h - py,
          )
          const centerDistance = Math.hypot(px - centerX, py - centerY)
          // 离其他物体尽量远，同时留在容器内部并靠近中心一些
          const value = nearestOther + Math.min(edgeDistance, 0.12) * 0.5 - centerDistance * 0.35
          if (value > bestScore) {
            bestScore = value
            anchorX = px
            anchorY = py
          }
        }
      }
    }

    item.box.ax = Math.round(anchorX * 10000) / 10000
    item.box.ay = Math.round(anchorY * 10000) / 10000
  }

  return accepted
}
