import { openDB, type DBSchema } from 'idb'
import type { PhotoImageRecord, PhotoRecord } from '../types'

interface SnapWordsDB extends DBSchema {
  photos: {
    key: string
    value: PhotoRecord
    indexes: { 'by-createdAt': number }
  }
  images: {
    key: string
    value: PhotoImageRecord
  }
}

const DB_NAME = 'snapwords-db'
const DB_VERSION = 1

const dbPromise = openDB<SnapWordsDB>(DB_NAME, DB_VERSION, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('photos')) {
      const store = db.createObjectStore('photos', { keyPath: 'id' })
      store.createIndex('by-createdAt', 'createdAt')
    }
    if (!db.objectStoreNames.contains('images')) {
      db.createObjectStore('images', { keyPath: 'id' })
    }
  },
})

export async function getAllPhotos(): Promise<PhotoRecord[]> {
  const db = await dbPromise
  const photos = await db.getAllFromIndex('photos', 'by-createdAt')
  return photos.reverse()
}

export async function getPhoto(id: string): Promise<PhotoRecord | undefined> {
  const db = await dbPromise
  return db.get('photos', id)
}

export async function saveNewPhoto(photo: PhotoRecord, blob: Blob): Promise<void> {
  const db = await dbPromise
  const tx = db.transaction(['photos', 'images'], 'readwrite')
  await Promise.all([
    tx.objectStore('photos').put(photo),
    tx.objectStore('images').put({ id: photo.id, blob }),
    tx.done,
  ])
}

export async function putPhoto(photo: PhotoRecord): Promise<void> {
  const db = await dbPromise
  await db.put('photos', photo)
}

export async function removePhoto(id: string): Promise<void> {
  const db = await dbPromise
  const tx = db.transaction(['photos', 'images'], 'readwrite')
  await Promise.all([
    tx.objectStore('photos').delete(id),
    tx.objectStore('images').delete(id),
    tx.done,
  ])
}

export async function getPhotoBlob(id: string): Promise<Blob | undefined> {
  const db = await dbPromise
  const record = await db.get('images', id)
  return record?.blob
}

let persistRequested = false
export function requestPersistentStorage(): void {
  if (persistRequested) return
  persistRequested = true
  try {
    void navigator.storage?.persist?.().catch(() => undefined)
  } catch {
    // 某些浏览器不支持持久化存储，忽略即可
  }
}
