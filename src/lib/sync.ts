const CHANNEL_NAME = 'snapwords-data'
const STORAGE_KEY = 'snapwords:last-change'

/** 数据变更后通知同源的小组件窗口刷新 */
export function notifyDataChanged(): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()))
  } catch {
    // 忽略隐私模式下的存储异常
  }
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(CHANNEL_NAME)
      channel.postMessage({ type: 'data-changed', at: Date.now() })
      channel.close()
    } catch {
      // 忽略
    }
  }
}

/** 订阅主应用的数据变更，返回取消订阅函数 */
export function subscribeDataChanged(onChange: () => void): () => void {
  let channel: BroadcastChannel | null = null
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME)
      channel.onmessage = () => onChange()
    } catch {
      channel = null
    }
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener('storage', onStorage)
    channel?.close()
  }
}
