export interface PreparedImage {
  blob: Blob
  thumb: string
  width: number
  height: number
}

export function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true
  return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name)
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image-load-failed'))
    img.src = src
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('canvas-encode-failed'))
      },
      type,
      quality,
    )
  })
}

function drawResized(
  img: HTMLImageElement,
  maxSide: number,
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const naturalW = img.naturalWidth
  const naturalH = img.naturalHeight
  if (!naturalW || !naturalH) throw new Error('image-empty')
  const scale = Math.min(1, maxSide / Math.max(naturalW, naturalH))
  const width = Math.max(1, Math.round(naturalW * scale))
  const height = Math.max(1, Math.round(naturalH * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas-unavailable')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, width, height)
  return { canvas, width, height }
}

/**
 * 把相册/相机原图压缩为最长边 1600px 的 JPEG，并生成一张缩略图。
 * 这样既省空间，也能让手机端识别更快。
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!isImageFile(file)) {
    throw new Error('请选择一张图片（JPG、PNG 或 WebP）。')
  }
  const sourceUrl = URL.createObjectURL(file)
  try {
    const img = await loadImageElement(sourceUrl)
    const { canvas, width, height } = drawResized(img, 1600)
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.88)
    const thumbCanvas = drawResized(img, 720).canvas
    const thumb = thumbCanvas.toDataURL('image/jpeg', 0.8)
    return { blob, thumb, width, height }
  } catch {
    throw new Error('这张图片读取失败了，请换成 JPG 或 PNG 再试试。')
  } finally {
    URL.revokeObjectURL(sourceUrl)
  }
}

/** 读取图片尺寸（用于测试图片或已有 Blob） */
export async function measureImage(blob: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(blob)
  try {
    const img = await loadImageElement(url)
    return { width: img.naturalWidth, height: img.naturalHeight }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** 把 dataURL 转成 Blob，便于测试/导入 */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl)
  return res.blob()
}
