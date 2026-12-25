import { useEffect, useRef, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { speak } from '../lib/speech'

type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl'
type Variant = 'yellow' | 'soft' | 'dark' | 'ghost'

interface SpeakButtonProps {
  text: string
  variant?: Variant
  size?: Size
  label?: string
  className?: string
}

const ICON_SIZE: Record<Size, number> = { xs: 12, sm: 14, md: 18, lg: 20, xl: 24 }

export function SpeakButton({
  text,
  variant = 'yellow',
  size = 'md',
  label,
  className = '',
}: SpeakButtonProps) {
  const { toast } = useApp()
  const [speaking, setSpeaking] = useState(false)
  const timerRef = useRef<number | null>(null)

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => clearTimer, [])

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    clearTimer()
    setSpeaking(true)
    const ok = speak(text, {
      onEnd: () => {
        clearTimer()
        setSpeaking(false)
      },
      onNotice: (message) => toast(message, 'warn'),
      onError: (message) => {
        clearTimer()
        setSpeaking(false)
        toast(message, 'warn')
      },
    })
    if (!ok) {
      setSpeaking(false)
      toast('当前浏览器不支持语音播放，请换用 Edge 或 Chrome 浏览器。', 'warn')
      return
    }
    // 兜底：极端情况下 onend 未触发时也复位动画（实际播放结束会提前清除）
    timerRef.current = window.setTimeout(() => setSpeaking(false), 2500 + text.length * 90)
  }

  return (
    <button
      type="button"
      className={`speak-btn speak-btn--${variant} speak-btn--${size} ${speaking ? 'is-speaking' : ''} ${className}`}
      onClick={handleClick}
      aria-label={label ?? `听 ${text} 的发音`}
      title="听发音"
    >
      <Volume2 size={ICON_SIZE[size]} strokeWidth={2.4} aria-hidden="true" />
    </button>
  )
}
