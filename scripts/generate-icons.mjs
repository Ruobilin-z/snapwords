import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const iconsDir = join(root, 'public', 'icons')
await mkdir(iconsDir, { recursive: true })

function iconSvg({ maskable = false } = {}) {
  const art = `
    <g transform="${maskable ? 'translate(46 46) scale(0.82)' : 'translate(0 0)'}">
      <g transform="rotate(-6 256 256)">
        <rect x="112" y="100" width="288" height="312" rx="80" fill="#F5C84C"/>
        <rect x="118" y="106" width="276" height="300" rx="74" fill="none" stroke="#FFD567" stroke-width="4" opacity="0.55"/>
        <text x="254" y="331" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="bold" font-style="italic" font-size="250" fill="#123A2F">S</text>
        <circle cx="397" cy="111" r="43" fill="#E97A5B" stroke="#0B3A2D" stroke-width="15"/>
      </g>
      <path d="M78 108l8 21 21 8-21 8-8 21-8-21-21-8 21-8 8-21Z" fill="#FBF7EC" opacity="0.86"/>
    </g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" fill="#0B3A2D"/>
    <circle cx="446" cy="66" r="168" fill="#F5C84C" opacity="0.10"/>
    <circle cx="42" cy="480" r="160" fill="#2A7D63" opacity="0.32"/>
    ${art}
  </svg>`
}

const standard = Buffer.from(iconSvg())
const maskable = Buffer.from(iconSvg({ maskable: true }))

await sharp(standard).resize(192, 192).png().toFile(join(iconsDir, 'icon-192.png'))
await sharp(standard).resize(512, 512).png().toFile(join(iconsDir, 'icon-512.png'))
await sharp(maskable).resize(512, 512).png().toFile(join(iconsDir, 'icon-maskable-512.png'))
await sharp(standard).resize(180, 180).png().toFile(join(iconsDir, 'apple-touch-icon.png'))

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="16" fill="#0B3A2D"/>
  <g transform="rotate(-6 32 32)">
    <rect x="13" y="11" width="38" height="42" rx="11" fill="#F5C84C"/>
    <text x="31" y="43" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="bold" font-style="italic" font-size="33" fill="#123A2F">S</text>
    <circle cx="51" cy="13" r="6" fill="#E97A5B" stroke="#0B3A2D" stroke-width="2"/>
  </g>
</svg>`
const { writeFile } = await import('node:fs/promises')
await writeFile(join(root, 'public', 'favicon.svg'), favicon, 'utf8')
console.log('Icons generated.')
