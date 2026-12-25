import type { Box, WordEntry } from '../types'
import { PROMPT_GROUPS } from '../data/detectionVocab'
import { selectDetections, type RawDetection } from './owlPostprocess'
import { createWordEntry, infoForWord } from './words'
// onnxruntime-web 的 ?url 资源由 Vite 构建处理，这里只需要 URL 字符串
import wasmModuleUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import wasmBinaryUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'

export type DetectionPhase = 'loading' | 'scanning'

interface DetectorOutput {
  label: string
  score: number
  box: { xmin: number; ymin: number; xmax: number; ymax: number }
}

interface OwlDetector {
  (image: unknown, labels: string[], options?: { threshold?: number; top_k?: number; percentage?: boolean }): Promise<
    DetectorOutput[]
  >
  dispose?: () => Promise<void>
}

interface DetectorRuntime {
  module: typeof import('@huggingface/transformers')
  detector: OwlDetector
}

type ChunkKind = 'model' | 'wasm'

interface ChunkManifest {
  total: number
  encoding?: 'gzip'
  chunks: Array<{ url: string; size: number }>
}

/**
 * 部署构建把 160MB 模型和 26MB WASM 切成 <25MiB 的分块放在同源静态目录，
 * 这里把分块边界对 Transformers.js / ONNX Runtime 隐藏成一个正常的 Response。
 * 好处：不走外部 Hugging Face / 镜像，不受 CORS 和跨网限速影响；
 * 分块文件名带哈希，可被浏览器 HTTP 缓存长期缓存。
 */
function createChunkedFetch(base: string, wasmAssetUrl: string) {
  const nativeFetch = window.fetch.bind(window)
  const onnxUrl = new URL('models/owlv2/onnx/model_quantized.onnx', base)
  const wasmUrl = new URL(wasmAssetUrl, window.location.href)
  const manifestUrls: Record<ChunkKind, string> = {
    model: new URL('__owl-manifests/model.json', base).href,
    wasm: new URL('__owl-manifests/wasm.json', base).href,
  }
  const MANIFEST_TIMEOUT_MS = 30_000
  const CHUNK_STALL_TIMEOUT_MS = 60_000
  const manifests: Partial<Record<ChunkKind, Promise<ChunkManifest>>> = {}

  function loadManifest(kind: ChunkKind): Promise<ChunkManifest> {
    let pending = manifests[kind]
    if (!pending) {
      pending = (async () => {
        const abort = new AbortController()
        const timer = window.setTimeout(() => abort.abort(), MANIFEST_TIMEOUT_MS)
        try {
          const response = await nativeFetch(manifestUrls[kind], { cache: 'no-cache', signal: abort.signal })
          if (!response.ok) throw new Error(`无法读取分块清单（${kind}: HTTP ${response.status}）`)
          const data = (await response.json()) as ChunkManifest
          if (!data || !Number.isFinite(data.total) || !Array.isArray(data.chunks) || data.chunks.length === 0) {
            throw new Error(`分块清单无效（${kind}）`)
          }
          if (data.encoding === 'gzip' && typeof DecompressionStream === 'undefined') {
            throw new Error('当前浏览器版本过低，无法解压识别模型，请升级浏览器后重试')
          }
          return data
        } finally {
          window.clearTimeout(timer)
        }
      })().catch((error) => {
        delete manifests[kind]
        throw error
      })
      manifests[kind] = pending
    }
    return pending
  }

  async function chunkedResponse(kind: ChunkKind, init?: RequestInit): Promise<Response> {
    const manifest = await loadManifest(kind)
    const headers = new Headers({
      'Content-Type': kind === 'wasm' ? 'application/wasm' : 'application/octet-stream',
      'Content-Length': String(manifest.total),
    })
    if (init?.method?.toUpperCase() === 'HEAD') return new Response(null, { status: 200, headers })
    // Transformers.js 下载前会用 Range: bytes=0-0 探测文件大小。
    // 直接返回 1 字节的 206 + Content-Range（解压后的真实总字节数），
    // 避免为了探测而真的去流式下载 20MB 的第一块（原实现会先下一块再丢弃）。
    if (new Headers(init?.headers).get('range') === 'bytes=0-0') {
      return new Response(new Uint8Array([0]), {
        status: 206,
        headers: {
          'Content-Type': kind === 'wasm' ? 'application/wasm' : 'application/octet-stream',
          'Content-Range': `bytes 0-0/${manifest.total}`,
          'Content-Length': '1',
        },
      })
    }

    const externalSignal = init?.signal ?? undefined
    let activeAbort: AbortController | null = null
    const abortActive = () => activeAbort?.abort()
    externalSignal?.addEventListener('abort', abortActive, { once: true })

    const rawStream = new ReadableStream<Uint8Array>({
      async start(streamCtl) {
        try {
          for (const chunk of manifest.chunks) {
            if (externalSignal?.aborted) throw new DOMException('已取消模型加载', 'AbortError')
            const chunkUrl = new URL(chunk.url, window.location.href).href
            let lastError: unknown
            let delivered = false
            for (let attempt = 0; attempt < 2 && !delivered; attempt += 1) {
              const fetchAbort = new AbortController()
              activeAbort = fetchAbort
              let stallTimer = 0
              let wroteAny = false
              const armStallTimer = () => {
                window.clearTimeout(stallTimer)
                stallTimer = window.setTimeout(() => fetchAbort.abort(), CHUNK_STALL_TIMEOUT_MS)
              }
              try {
                armStallTimer()
                const response = await nativeFetch(chunkUrl, { signal: fetchAbort.signal })
                if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)
                const reader = response.body.getReader()
                try {
                  while (true) {
                    const { done, value } = await reader.read()
                    if (done) break
                    // 只要还在持续收到数据就重置“卡死”计时；20MB 分块在很慢的网络上也能下完
                    armStallTimer()
                    if (value?.byteLength) {
                      wroteAny = true
                      streamCtl.enqueue(value)
                    }
                  }
                } finally {
                  reader.releaseLock()
                }
                delivered = true
              } catch (error) {
                if (externalSignal?.aborted) throw error
                // 已经开始写入的部分数据无法安全重试（重试会重复字节），只能报错让用户重试整张照片
                if (wroteAny) throw error
                lastError = error
                if (attempt === 0) await new Promise((resolve) => window.setTimeout(resolve, 260))
              } finally {
                window.clearTimeout(stallTimer)
              }
            }
            if (!delivered) {
              throw lastError instanceof Error ? lastError : new Error('模型分块下载失败')
            }
          }
          streamCtl.close()
        } catch (error) {
          streamCtl.error(error)
        } finally {
          externalSignal?.removeEventListener('abort', abortActive)
        }
      },
      cancel() {
        abortActive()
      },
    })

    const body =
      manifest.encoding === 'gzip'
        ? (rawStream as unknown as ReadableStream<Uint8Array>).pipeThrough(
            new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>,
          )
        : rawStream
    return new Response(body, { status: 200, headers })
  }

  return (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const url = new URL(raw, window.location.href)
    if (url.origin === window.location.origin) {
      if (url.pathname === onnxUrl.pathname) return chunkedResponse('model', init)
      if (url.pathname === wasmUrl.pathname) return chunkedResponse('wasm', init)
    }
    return nativeFetch(input, init)
  }
}

type ProgressListener = (percent: number) => void

const PROMPTS = PROMPT_GROUPS.map((item) => item.prompt)
const progressListeners = new Set<ProgressListener>()
let runtimePromise: Promise<DetectorRuntime> | null = null

/** 先加载按需下载的代码与模型，再返回 OWLv2 推理管线 */
async function loadRuntime(onProgress?: ProgressListener): Promise<DetectorRuntime> {
  if (onProgress) progressListeners.add(onProgress)
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const module = await import('@huggingface/transformers')
      const { env, pipeline } = module
      const base = new URL(import.meta.env.BASE_URL || '/', window.location.href).href
      // 三种模型来源：
      // - local（默认）：模型随 public/models 打包，离线优先
      // - remote（临时分享 --mode share）：从公共镜像加载
      // - selfhost（部署 --mode deploy）：模型/WASM 由本站分块托管，不依赖外部 CDN
      const modelSource = String(import.meta.env.VITE_MODEL_SOURCE || 'local')
      const useRemoteModel = modelSource === 'remote'
      const useSelfHostedChunks = modelSource === 'selfhost'
      const remoteHost = `${String(import.meta.env.VITE_MODEL_HOST || 'https://hf-mirror.com').replace(/\/+$/, '')}/`
      const remoteModelId =
        import.meta.env.VITE_MODEL_ID || 'onnx-community/owlv2-base-patch16-ensemble-ONNX'

      if (useRemoteModel) {
        env.allowLocalModels = false
        env.allowRemoteModels = true
        env.remoteHost = remoteHost
        env.remotePathTemplate = '{model}/resolve/main/'
      } else if (useSelfHostedChunks) {
        env.allowLocalModels = false
        env.allowRemoteModels = true
        env.remoteHost = base
        env.remotePathTemplate = 'models/{model}/'
        // 模型 ONNX 与 ORT WASM 的虚拟 URL 由分块拼装返回，其余文件正常走同源静态资源
        env.fetch = createChunkedFetch(base, wasmBinaryUrl) as typeof env.fetch
      } else {
        env.allowLocalModels = true
        env.localModelPath = new URL('models/', base).href
        // v4 会用 remoteHost 发 Range 请求确认 tokenizer / processor 是否存在；
        // 这里把“远端”指向本站的模型目录，既避免访问外网，也让浏览器里的本地模型能正常探测到文件。
        env.allowRemoteModels = true
        env.remoteHost = base
        env.remotePathTemplate = 'models/{model}/'
      }
      // 识别模型的 WASM 运行时默认从本项目静态资源（或分享版外部镜像）加载；
      // 部署构建把 .wasm 切成同源分块，由上面的 env.fetch 拼装。
      if (env.backends.onnx.wasm) {
        const wasmBase = String(import.meta.env.VITE_WASM_BASE || '').trim()
        if (wasmBase) {
          const baseWithSlash = wasmBase.endsWith('/') ? wasmBase : `${wasmBase}/`
          env.backends.onnx.wasm.wasmPaths = {
            mjs: `${baseWithSlash}ort-wasm-simd-threaded.asyncify.mjs`,
            wasm: `${baseWithSlash}ort-wasm-simd-threaded.asyncify.wasm`,
          }
        } else {
          // 这两个 URL 由 Vite 打进带哈希的站点资源；Service Worker 会预缓存 JS/CSS/mjs，
          // WASM（默认构建由 SW 预缓存；部署构建为分块）由 ONNX Runtime 自行缓存。
          env.backends.onnx.wasm.wasmPaths = {
            mjs: wasmModuleUrl,
            wasm: wasmBinaryUrl,
          }
        }
        env.backends.onnx.wasm.proxy = false
      }

      const onModelProgress = (event: { status?: string; file?: string; progress?: number }) => {
        if (event?.status !== 'progress' || typeof event.progress !== 'number') return
        if (!/\.onnx$/i.test(event.file ?? '')) return
        const percent = Math.max(0, Math.min(100, Math.round(event.progress)))
        for (const listener of progressListeners) listener(percent)
      }

      const detector = (await pipeline('zero-shot-object-detection', useRemoteModel ? remoteModelId : 'owlv2', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: onModelProgress,
      })) as unknown as OwlDetector

      for (const listener of progressListeners) listener(100)
      return { module, detector }
    })().catch((error) => {
      runtimePromise = null
      throw error
    })
  }
  try {
    return await runtimePromise
  } finally {
    if (onProgress) progressListeners.delete(onProgress)
  }
}

export async function recognizeScene(
  imageBlob: Blob,
  onPhase?: (phase: DetectionPhase) => void,
  onProgress?: ProgressListener,
): Promise<WordEntry[]> {
  onPhase?.('loading')
  let runtime: DetectorRuntime
  try {
    runtime = await loadRuntime(onProgress)
  } catch (error) {
    console.error('Failed to load object detection model', error)
    throw new Error('增强识别模型加载失败。请确认模型文件可访问、网络正常，然后再试一次。')
  }

  onPhase?.('scanning')
  // 让“扫描中”动画先渲染一帧
  await new Promise<void>((resolve) => window.setTimeout(resolve, 60))

  let raw: RawDetection[]
  try {
    // 直接把准备好的图片 Blob 交给模型处理器（只做一次缩放），
    // 不在中间再画一层 canvas、二次缩放，识别结果更稳定。
    const image = await runtime.module.RawImage.fromBlob(imageBlob)
    try {
      raw = (await runtime.detector(image, PROMPTS, {
        threshold: 0.06,
        top_k: 800,
        percentage: true,
      })) as RawDetection[]
    } finally {
      const disposable = image as unknown as { dispose?: () => void }
      disposable.dispose?.()
    }
  } catch (error) {
    console.error('Object detection failed', error)
    throw new Error('识别过程出了点小问题，可以再试一次。')
  }

  const selected = selectDetections(raw)

  // 按规范英文单词合并，保留每个物体各自的检测框和圆点位置
  const words = new Map<string, WordEntry>()
  for (const detection of selected) {
    const info = infoForWord(detection.word)
    const key = info.word.toLowerCase()
    const existing = words.get(key)
    if (existing) {
      existing.boxes.push(detection.box)
      existing.confidence = Math.max(existing.confidence ?? 0, detection.score)
    } else {
      words.set(
        key,
        createWordEntry(info, {
          boxes: [detection.box],
          confidence: detection.score,
        }),
      )
    }
  }
  return [...words.values()]
}

/** 检测框中心点（优先使用检测时选好的圆点位置） */
export function boxCenter(box: Box): { x: number; y: number } {
  return {
    x: box.ax ?? box.x + box.w / 2,
    y: box.ay ?? box.y + box.h / 2,
  }
}
