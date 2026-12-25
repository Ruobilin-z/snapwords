import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { PhotoRecord, ToastMessage, WordEntry, WordInfo } from '../types'
import { getAllPhotos, putPhoto, removePhoto, requestPersistentStorage, saveNewPhoto } from '../lib/db'
import { notifyDataChanged } from '../lib/sync'
import { applyWordInfo, createWordEntry } from '../lib/words'

interface AppContextValue {
  photos: PhotoRecord[]
  loading: boolean
  loadError: string | null
  addPhoto: (photo: PhotoRecord, blob: Blob) => Promise<void>
  updatePhoto: (id: string, updater: (photo: PhotoRecord) => PhotoRecord) => Promise<PhotoRecord | null>
  deletePhoto: (id: string) => Promise<void>
  patchWord: (photoId: string, wordId: string, updater: (word: WordEntry) => WordEntry) => Promise<void>
  toggleStar: (photoId: string, wordId: string) => void
  updateWordWithInfo: (photoId: string, wordId: string, info: WordInfo) => Promise<void>
  deleteWord: (photoId: string, wordId: string) => Promise<void>
  addWord: (photoId: string, info: WordInfo) => Promise<WordEntry | null>
  toasts: ToastMessage[]
  toast: (text: string, tone?: ToastMessage['tone']) => void
  dismissToast: (id: number) => void
}

const AppContext = createContext<AppContextValue | null>(null)

let toastSeq = 0

export function AppProvider({ children }: { children: ReactNode }) {
  const [photos, setPhotos] = useState<PhotoRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const photosRef = useRef<PhotoRecord[]>([])
  const timersRef = useRef<number[]>([])

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'default') => {
      const id = ++toastSeq
      // 只保留最新一条，避免连续操作时提示条堆叠遮挡界面
      setToasts([{ id, text, tone }])
      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id))
      }, 2400)
      timersRef.current.push(timer)
    },
    [],
  )

  useEffect(() => {
    let alive = true
    requestPersistentStorage()
    getAllPhotos()
      .then((loaded) => {
        if (!alive) return
        photosRef.current = loaded
        setPhotos(loaded)
      })
      .catch((error) => {
        console.error('Failed to load photos', error)
        if (alive) setLoadError('本地数据读取失败，请刷新页面试试。')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) window.clearTimeout(timer)
    }
  }, [])

  const commit = useCallback((next: PhotoRecord[]) => {
    photosRef.current = next
    setPhotos(next)
  }, [])

  const addPhoto = useCallback(
    async (photo: PhotoRecord, blob: Blob) => {
      const next = [photo, ...photosRef.current.filter((item) => item.id !== photo.id)].sort(
        (a, b) => b.createdAt - a.createdAt,
      )
      commit(next)
      try {
        await saveNewPhoto(photo, blob)
        notifyDataChanged()
      } catch (error) {
        console.error('Failed to save photo', error)
        commit(photosRef.current.filter((item) => item.id !== photo.id))
        throw new Error('照片保存失败，可能是设备存储空间不足。')
      }
    },
    [commit],
  )

  const updatePhoto = useCallback(
    async (id: string, updater: (photo: PhotoRecord) => PhotoRecord): Promise<PhotoRecord | null> => {
      const current = photosRef.current.find((item) => item.id === id)
      if (!current) return null
      const updated = updater(current)
      if (updated === current) return current
      commit(photosRef.current.map((item) => (item.id === id ? updated : item)))
      try {
        await putPhoto(updated)
        notifyDataChanged()
      } catch (error) {
        console.error('Failed to update photo', error)
        toast('保存失败，请检查设备存储空间。', 'warn')
      }
      return updated
    },
    [commit, toast],
  )

  const deletePhoto = useCallback(
    async (id: string) => {
      const previous = photosRef.current
      commit(previous.filter((item) => item.id !== id))
      try {
        await removePhoto(id)
        notifyDataChanged()
      } catch (error) {
        console.error('Failed to delete photo', error)
        commit(previous)
        toast('删除失败了，请再试一次。', 'warn')
      }
    },
    [commit, toast],
  )

  const patchWord = useCallback(
    async (photoId: string, wordId: string, updater: (word: WordEntry) => WordEntry) => {
      await updatePhoto(photoId, (photo) => ({
        ...photo,
        words: photo.words.map((word) => (word.id === wordId ? updater(word) : word)),
      }))
    },
    [updatePhoto],
  )

  const toggleStar = useCallback(
    (photoId: string, wordId: string) => {
      void patchWord(photoId, wordId, (word) => ({ ...word, starred: !word.starred }))
    },
    [patchWord],
  )

  const updateWordWithInfo = useCallback(
    async (photoId: string, wordId: string, info: WordInfo) => {
      await patchWord(photoId, wordId, (word) => applyWordInfo(word, info))
    },
    [patchWord],
  )

  const deleteWord = useCallback(
    async (photoId: string, wordId: string) => {
      await updatePhoto(photoId, (photo) => ({
        ...photo,
        words: photo.words.filter((word) => word.id !== wordId),
      }))
    },
    [updatePhoto],
  )

  const addWord = useCallback(
    async (photoId: string, info: WordInfo): Promise<WordEntry | null> => {
      let created: WordEntry | null = null
      const updated = await updatePhoto(photoId, (photo) => {
        const duplicate = photo.words.some(
          (word) => word.text.trim().toLowerCase() === info.word.trim().toLowerCase(),
        )
        if (duplicate) return photo
        created = createWordEntry(info)
        return { ...photo, words: [...photo.words, created] }
      })
      return updated && created ? created : null
    },
    [updatePhoto],
  )

  const value = useMemo<AppContextValue>(
    () => ({
      photos,
      loading,
      loadError,
      addPhoto,
      updatePhoto,
      deletePhoto,
      patchWord,
      toggleStar,
      updateWordWithInfo,
      deleteWord,
      addWord,
      toasts,
      toast,
      dismissToast,
    }),
    [
      photos,
      loading,
      loadError,
      addPhoto,
      updatePhoto,
      deletePhoto,
      patchWord,
      toggleStar,
      updateWordWithInfo,
      deleteWord,
      addWord,
      toasts,
      toast,
      dismissToast,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
