import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, LoaderCircle, Sparkles } from 'lucide-react'
import type { WordInfo } from '../types'
import { lookupLocal, lookupWordInfo, normalizeWord, searchLocalWords } from '../lib/words'
import { Sheet } from './Sheet'

interface WordFormSheetProps {
  open: boolean
  mode: 'add' | 'edit'
  initialValue?: string
  existingWords?: string[]
  onClose: () => void
  onSubmit: (info: WordInfo) => Promise<void> | void
}

export function WordFormSheet({
  open,
  mode,
  initialValue = '',
  existingWords = [],
  onClose,
  onSubmit,
}: WordFormSheetProps) {
  const [value, setValue] = useState(initialValue)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    if (open) {
      setValue(initialValue)
      setError(null)
      setLoading(false)
    }
  }, [open, initialValue])

  const trimmed = value.trim()
  const localPreview = useMemo(() => lookupLocal(trimmed), [trimmed])
  const suggestions = useMemo(() => {
    const infos = searchLocalWords(trimmed, 10)
    const currentKey = normalizeWord(initialValue)
    const seen = new Set<string>()
    return infos
      .filter((info) => {
        const key = normalizeWord(info.word)
        if (mode === 'edit' && key === currentKey) return false
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .slice(0, 6)
  }, [trimmed, initialValue, mode])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (loading) return
    const key = normalizeWord(trimmed)
    if (!key) {
      setError('请输入英文单词，比如 mug 或 cup。')
      inputRef.current?.focus()
      return
    }
    if (mode === 'edit' && key === normalizeWord(initialValue)) {
      setError('单词还没有变化，改一下再保存吧。')
      inputRef.current?.focus()
      return
    }
    const currentKey = normalizeWord(initialValue)
    if (existingWords.some((w) => normalizeWord(w) === key && !(mode === 'edit' && key === currentKey))) {
      setError(`这张照片里已经有「${trimmed}」了。`)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const info = await lookupWordInfo(trimmed)
      if (!aliveRef.current) return
      const infoKey = normalizeWord(info.word)
      if (
        existingWords.some(
          (w) => normalizeWord(w) === infoKey && !(mode === 'edit' && normalizeWord(w) === currentKey),
        )
      ) {
        setError(`这张照片里已经有「${info.word}」了。`)
        return
      }
      await onSubmit(info)
      if (aliveRef.current) onClose()
    } catch {
      if (aliveRef.current) setError('保存时出了点问题，请再试一次。')
    } finally {
      if (aliveRef.current) setLoading(false)
    }
  }

  const title = mode === 'edit' ? '改一下这个单词' : '添加一个单词'
  const subtitle =
    mode === 'edit'
      ? '输入正确的英文，音标、中文释义和例句会自动更新。'
      : '输入英文单词，自动补全音标、中文释义和例句。'

  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <form className="word-form" onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="word-input">
          英文单词或短语
        </label>
        <div className={`word-input-wrap ${error ? 'has-error' : ''}`}>
          <input
            id="word-input"
            ref={inputRef}
            className="word-input"
            type="text"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              if (error) setError(null)
            }}
            placeholder="例如 mug / notebook"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={48}
            autoFocus
            disabled={loading}
          />
          {trimmed && !loading && (
            <button
              type="button"
              className="input-clear"
              aria-label="清空输入"
              onClick={() => {
                setValue('')
                inputRef.current?.focus()
              }}
            >
              ×
            </button>
          )}
        </div>
        {error && <p className="form-error">{error}</p>}

        {suggestions.length > 0 && (
          <div className="suggest-block">
            <p className="field-hint">
              <Sparkles size={13} aria-hidden="true" /> {trimmed ? '词库里的相近词' : '试试这些常见词'}
            </p>
            <div className="suggest-list">
              {suggestions.map((info) => (
                <button
                  key={info.word}
                  type="button"
                  className="suggest-chip"
                  onClick={() => {
                    setValue(info.word)
                    setError(null)
                    inputRef.current?.focus()
                  }}
                  disabled={loading}
                >
                  <strong>{info.word}</strong>
                  <span>{info.zh.split('；')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {trimmed && (
          <div className="word-preview">
            <div className="word-preview-label">{localPreview ? '词库预览' : '联网查询'}</div>
            {localPreview ? (
              <>
                <div className="word-preview-head">
                  <strong>{localPreview.word}</strong>
                  <span>{localPreview.ipa}</span>
                </div>
                <p className="word-preview-zh">{localPreview.zh}</p>
                <p className="word-preview-example">
                  {localPreview.exampleEn}
                  <span>{localPreview.exampleZh}</span>
                </p>
              </>
            ) : (
              <p className="word-preview-note">
                词库里暂时没有「{trimmed}」。保存时会自动联网查询音标与例句；离线时会用拼读规则生成。
              </p>
            )}
          </div>
        )}

        <button type="submit" className="btn btn-primary btn-wide word-submit" disabled={loading}>
          {loading ? (
            <>
              <LoaderCircle size={19} className="spin" aria-hidden="true" />
              正在更新音标与例句…
            </>
          ) : (
            <>
              {mode === 'edit' ? '保存修改' : '添加到照片'}
              <ArrowRight size={18} aria-hidden="true" />
            </>
          )}
        </button>
      </form>
    </Sheet>
  )
}
