import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const root = fileURLToPath(new URL('.', import.meta.url))

/** 单块上限要低于 Cloudflare Pages 的 25 MiB 文件限制 */
const CHUNK_BYTES = 20_000_000
const isRuntimeWasm = (file: string) => /^ort-wasm-.*\.wasm$/i.test(file)
const isRuntimeMjs = (file: string) => /^ort-wasm-.*\.mjs$/i.test(file)

interface ChunkManifest {
  total: number
  encoding: 'gzip'
  chunks: Array<{ url: string; size: number }>
}

/**
 * 把一个超大模型/WASM 文件切成多块存放到部署目录，供浏览器端按顺序拼回。
 * 哈希文件名可安全使用长期缓存；固定名称的 manifest 由页面读取。
 */
async function splitIntoChunks(
  sourcePath: string,
  chunksDir: string,
  manifestsDir: string,
  prefix: string,
  manifestName: string,
): Promise<ChunkManifest> {
  // ONNX 量化权重和 WASM 都能被 gzip 压掉约 20%–60%，先整文件压缩再切片；
  // 浏览器端把分块拼成完整压缩流后交给 DecompressionStream 解压。
  const original = await readFile(sourcePath)
  const data = gzipSync(original, { level: 6 })
  const digest = createHash('sha256').update(data).digest('hex').slice(0, 12)
  const chunks: ChunkManifest['chunks'] = []
  for (let offset = 0, index = 0; offset < data.length; offset += CHUNK_BYTES, index += 1) {
    const part = data.subarray(offset, offset + CHUNK_BYTES)
    const url = `/__owl-chunks/${prefix}-${digest}-${String(index).padStart(3, '0')}.bin`
    await writeFile(resolve(chunksDir, url.split('/').pop() as string), part)
    chunks.push({ url, size: part.length })
  }
  const manifest: ChunkManifest = { total: original.length, encoding: 'gzip', chunks }
  await writeFile(resolve(manifestsDir, manifestName), JSON.stringify(manifest), 'utf8')
  return manifest
}

interface SwAssetsOptions {
  /** deploy 构建：把 155MB 模型和 27MB WASM 切块，全部同源托管 */
  selfHostChunks?: boolean
  /** share 构建：WASM 从外部镜像加载，删除本地 wasm/mjs */
  externalRuntime?: boolean
  /** share 构建：模型从外部镜像加载，删除本地 models */
  removeLocalModels?: boolean
}

/**
 * 构建结束后：
 * - 把带哈希的 JS / CSS / 字体列表写进 sw.js，Service Worker 安装时可预缓存；
 * - 按构建模式瘦身/分块，避免 Cloudflare Pages 单文件 25 MiB 限制。
 */
function finalizeBuildAssets(outDirName: string, options: SwAssetsOptions = {}) {
  return {
    name: 'snapwords-sw-assets',
    apply: 'build' as const,
    async closeBundle() {
      const outDir = resolve(root, outDirName)
      const assetsDir = resolve(outDir, 'assets')
      const swPath = resolve(outDir, 'sw.js')
      try {
        const files = await readdir(assetsDir)
        // 分享构建（模型/WASM 走外部镜像）不预缓存也不保留本地 27MB WASM；
        // 部署构建把 WASM 切块后同源加载，Service Worker 不直接预缓存，由 ONNX Runtime 下载后缓存。
        const skipRuntime = (file: string) =>
          options.externalRuntime
            ? isRuntimeWasm(file) || isRuntimeMjs(file)
            : options.selfHostChunks
              ? isRuntimeWasm(file)
              : false
        const urls = files
          .filter((file) => /\.(js|mjs|css|woff2|wasm)$/.test(file))
          .filter((file) => !skipRuntime(file))
          .sort()
          .map((file) => `/assets/${file}`)
        const source = await readFile(swPath, 'utf8')
        await writeFile(swPath, source.replace('const BUILD_ASSETS = []', `const BUILD_ASSETS = ${JSON.stringify(urls)}`), 'utf8')

        if (options.selfHostChunks) {
          const chunksDir = resolve(outDir, '__owl-chunks')
          const manifestsDir = resolve(outDir, '__owl-manifests')
          await mkdir(chunksDir, { recursive: true })
          await mkdir(manifestsDir, { recursive: true })

          const onnxPath = resolve(outDir, 'models/owlv2/onnx/model_quantized.onnx')
          const modelManifest = await splitIntoChunks(onnxPath, chunksDir, manifestsDir, 'model', 'model.json')
          await rm(onnxPath, { force: true })

          const wasmFile = files.find(isRuntimeWasm)
          if (!wasmFile) throw new Error('未找到 ONNX Runtime WASM 文件，无法生成部署分块')
          const wasmManifest = await splitIntoChunks(
            resolve(assetsDir, wasmFile),
            chunksDir,
            manifestsDir,
            'wasm',
            'wasm.json',
          )
          await rm(resolve(assetsDir, wasmFile), { force: true })
          const mb = (bytes: number) => (bytes / 1048576).toFixed(1)
          console.log(
            `  owl-chunks: model ${mb(modelManifest.total)} MB → ${mb(modelManifest.chunks.reduce((sum, c) => sum + c.size, 0))} MB gzip，${modelManifest.chunks.length} 块`,
          )
          console.log(
            `  owl-chunks: wasm ${mb(wasmManifest.total)} MB → ${mb(wasmManifest.chunks.reduce((sum, c) => sum + c.size, 0))} MB gzip，${wasmManifest.chunks.length} 块`,
          )
        }

        if (options.externalRuntime) {
          await Promise.all(
            files
              .filter((file) => isRuntimeWasm(file) || isRuntimeMjs(file))
              .map((file) => rm(resolve(assetsDir, file), { force: true })),
          )
        }
        if (options.removeLocalModels) {
          await rm(resolve(outDir, 'models'), { recursive: true, force: true })
        }
      } catch (error) {
        this.warn(`构建后处理失败：${String(error)}`)
        throw error
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const shareMode = mode === 'share'
  const deployMode = mode === 'deploy'
  const remoteBuild = shareMode || deployMode
  const env = loadEnv(mode, root, 'VITE_')
  const outDir = deployMode ? 'dist-deploy' : shareMode ? 'dist-share' : 'dist'
  const modelSource = String(env.VITE_MODEL_SOURCE || 'local')
  const selfHostChunks = deployMode && modelSource === 'selfhost'
  const externalRuntime = remoteBuild && Boolean(env.VITE_WASM_BASE?.trim())
  const removeLocalModels = remoteBuild && modelSource === 'remote'
  return {
    plugins: [
      react(),
      finalizeBuildAssets(outDir, {
        selfHostChunks,
        externalRuntime,
        removeLocalModels,
      }),
    ],
    build: {
      outDir,
      // Transformers.js + ONNX Runtime 的按需推理包较大，但只在识别时加载
      chunkSizeWarningLimit: 1600,
      rollupOptions: {
        input: {
          main: resolve(root, 'index.html'),
          widget: resolve(root, 'widget.html'),
        },
      },
    },
    server: {
      port: 5173,
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'credentialless',
      },
    },
    preview: {
      port: 4173,
      // 允许通过临时公网隧道（如 tunnelmole / trycloudflare）访问，仅用于分享演示
      allowedHosts: true,
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'credentialless',
      },
    },
  }
})
