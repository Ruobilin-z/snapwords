export interface Box {
  /** 归一化坐标，相对图片宽高，取值 0–1 */
  x: number
  y: number
  w: number
  h: number
  /** 圆点位置（归一化）；省略时取检测框中心。用于让容器类物体的圆点避开内部物品 */
  ax?: number
  ay?: number
}

export interface WordProgress {
  /** 当前所处的艾宾浩斯间隔档位：0→1天，1→2天，2→4天，3→7天，4→15天，5→30天，6→60天 */
  stage: number
  /** 到期日当地 0 点的时间戳 */
  dueAt: number
  reviews: number
  lapses: number
  lastReviewedAt?: number
}

export interface WordEntry {
  id: string
  text: string
  ipa: string
  zh: string
  pos: string
  exampleEn: string
  exampleZh: string
  /** 检测框（可能多个）；手工添加或无法定位的词为空 */
  boxes: Box[]
  confidence?: number
  starred: boolean
  createdAt: number
  progress: WordProgress
}

export interface PhotoRecord {
  id: string
  title: string
  createdAt: number
  width: number
  height: number
  /** 压缩后的缩略图 data URL，用于列表、复习卡片和小组件 */
  thumb: string
  words: WordEntry[]
}

export interface PhotoImageRecord {
  id: string
  blob: Blob
}

export interface WordInfo {
  word: string
  ipa: string
  zh: string
  pos: string
  exampleEn: string
  exampleZh: string
}

export interface LexiconEntry extends WordInfo {
  aliases?: string[]
}

export interface DetectionHint {
  label: string
  zh: string
  score: number
}

export type ReviewMode = 'due' | 'early'

export interface ReviewItem {
  key: string
  photoId: string
  wordId: string
  repeated: boolean
}

export interface ReviewSessionState {
  mode: ReviewMode
  items: ReviewItem[]
  index: number
  /** 本轮第一次没认出的词（key），用于总结和去重展示 */
  missedKeys: string[]
  knownCount: number
  startedAt: number
  total: number
}

export interface ReviewSummary {
  mode: ReviewMode
  total: number
  knownFirstTry: number
  missed: number
  missedKeys: string[]
  finishedAt: number
}

export interface ToastMessage {
  id: number
  text: string
  tone?: 'default' | 'success' | 'warn'
}
