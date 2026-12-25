#!/usr/bin/env node
/**
 * 一键把 SnapWords 临时分享到公网：
 *   1. 构建“分享模式”（模型/WASM 从公共镜像加载，产物很小）
 *   2. 启动本地预览（带 COOP/COEP 头，摄像头和 PWA 可用）
 *   3. 创建 Tunnelmole 免费 HTTPS 隧道，打印公网地址
 *
 * 链接只在本次运行期间有效；正式长期使用请看 README 的「部署到公网」。
 */
import { readdir, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'
import { tunnelmole } from 'tunnelmole'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.env.SHARE_PORT || 4173)

async function folderSize(dir) {
  let total = 0
  let entries = []
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) total += await folderSize(full)
    else {
      try {
        total += (await stat(full)).size
      } catch {
        // 忽略并发删除的文件
      }
    }
  }
  return total
}

let server = null
let closing = false

function close(code = 0) {
  if (closing) return
  closing = true
  console.log('\n正在关闭本地预览和公网隧道……')
  try {
    server?.httpServer?.close()
  } catch {
    // 忽略
  }
  process.exit(code)
}

process.on('SIGINT', () => close(0))
process.on('SIGTERM', () => close(0))

try {
  console.log('① 构建分享版本（模型 / WASM 从公共镜像加载，不通过本机上传）……')
  await build({ root, mode: 'share', logLevel: 'warn' })
  const sizeMb = ((await folderSize(resolve(root, 'dist-share'))) / (1024 * 1024)).toFixed(1)
  console.log(`   构建完成，部署体积约 ${sizeMb} MB`)

  console.log('② 启动本地预览服务……')
  server = await preview({
    root,
    mode: 'share',
    preview: { port, host: '::', strictPort: true },
    logLevel: 'warn',
  })

  console.log('③ 创建公网 HTTPS 隧道（Tunnelmole 免费版）……')
  const result = await tunnelmole({ port })
  const url = Array.isArray(result) ? result.find((item) => String(item).startsWith('https://')) || result[0] : result
  if (typeof url !== 'string' || !url.startsWith('https://')) {
    throw new Error(`未能获取公网 HTTPS 地址：${String(url)}`)
  }

  console.log('')
  console.log('============================================================')
  console.log('  SnapWords 公网访问地址（发给对方直接打开）：')
  console.log(`  ${url}`)
  console.log('============================================================')
  console.log('')
  console.log('使用说明：')
  console.log('  • 保持这个窗口打开；电脑休眠、断网或关闭窗口后链接就会失效。')
  console.log('  • 这是免费临时隧道，重启后会换一个新地址；要固定地址请做正式部署。')
  console.log('  • 首次使用需下载约 190MB 的识别模型（来自公共镜像，不经过本机），')
  console.log('    约 1 分钟后可识别；之后会缓存在访问者自己的浏览器里。')
  console.log('  • 每位访问者的照片和单词只保存在他自己的设备上，你无法看到对方的数据。')
  console.log('  • 按 Ctrl+C 可停止分享。')
  console.log('')
  console.log(`本机地址：http://localhost:${port}`)

  // 保持进程存活；Tunnelmole SDK 自己维护自动重连
  await new Promise(() => {})
} catch (error) {
  console.error('\n分享启动失败：', error instanceof Error ? error.message : error)
  try {
    server?.httpServer?.close()
  } catch {
    // 忽略
  }
  process.exit(1)
}
