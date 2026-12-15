import { get, set } from 'idb-keyval'
import { useCallback, useEffect, useRef, useState } from 'react'
import { arrayMove } from '@dnd-kit/sortable'
import { isHeic, processImage } from './image'

export interface PuzzleRecord {
  id: string
  /** คำถามที่แสดงตอนทาย (ว่าง = ใช้ DEFAULT_QUESTION) */
  question: string
  answer: string
  pieces: number
  blob: Blob
  w: number
  h: number
  /** รูปเฉลย (ไม่บังคับ) */
  answerBlob?: Blob
  answerW?: number
  answerH?: number
}
export interface Puzzle extends PuzzleRecord {
  url: string
  answerUrl?: string
}

const KEY = 'puzzles'
export const DEFAULT_QUESTION = 'ภาพนี้คืออะไร? ที่ไหน?'

// crypto.randomUUID มีเฉพาะ secure context (https/localhost) เปิดผ่าน IP ในวง LAN จะไม่มี
const newId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

/** ผลการเพิ่มรูป: ชื่อไฟล์ที่ไม่สำเร็จ แยกไฟล์ HEIC (เบราว์เซอร์ส่วนใหญ่ถอดรหัสไม่ได้) ออกมา */
export interface AddResult {
  heic: string[]
  failed: string[]
}

/** สาเหตุที่บันทึกลงเครื่องไม่ได้ ใช้แสดงเตือนผู้ใช้ */
export type StorageIssue = 'unavailable' | 'quota' | null

const issueOf = (e: unknown): StorageIssue =>
  e instanceof DOMException && e.name === 'QuotaExceededError' ? 'quota' : 'unavailable'

const persist = (items: Puzzle[], onResult: (issue: StorageIssue) => void) =>
  set(
    KEY,
    items.map(({ url: _url, answerUrl: _answerUrl, ...rec }) => rec),
  ).then(
    () => onResult(null),
    (e) => {
      console.error('[puzzle] save to IndexedDB failed', e)
      onResult(issueOf(e))
    },
  )

/*
 * IndexedDB เขียนแบบ async และโดนตัดทิ้งถ้าแท็บรีโหลด/ปิดระหว่างเขียน ตอนซ่อนหรือปิดแท็บจึงจดลำดับและ
 * ข้อความ (ไม่รวมรูป) ลง localStorage แบบ sync ไว้ด้วย แล้วรวมกลับตอนโหลด สแนปช็อตนี้ใหม่กว่า IndexedDB เสมอ
 * เพราะถูกลบทิ้งทุกครั้งที่เริ่มบันทึกรอบปกติ
 */
const SNAP_KEY = 'jp-unsaved'
type Snap = Pick<PuzzleRecord, 'id' | 'question' | 'answer' | 'pieces'>[]

function writeSnap(items: Puzzle[]) {
  try {
    const snap: Snap = items.map(({ id, question, answer, pieces }) => ({ id, question, answer, pieces }))
    localStorage.setItem(SNAP_KEY, JSON.stringify(snap))
  } catch {
    /* ignore */
  }
}
function dropSnap() {
  try {
    localStorage.removeItem(SNAP_KEY)
  } catch {
    /* ignore */
  }
}
function applySnap(recs: PuzzleRecord[]): PuzzleRecord[] {
  let snap: Snap | null = null
  try {
    snap = JSON.parse(localStorage.getItem(SNAP_KEY) ?? 'null')
  } catch {
    /* ignore */
  }
  if (!snap) return recs
  const byId = new Map(recs.map((r) => [r.id, r]))
  // รูปที่ไม่อยู่ในสแนปช็อตคือรูปที่ถูกลบไปก่อนปิดแท็บ รูปที่ไม่มีใน IndexedDB คือรูปที่ยังบันทึกไม่ทัน
  return snap.flatMap((s) => {
    const r = byId.get(s.id)
    return r ? [{ ...r, question: s.question, answer: s.answer, pieces: s.pieces }] : []
  })
}

export function usePuzzles() {
  const [items, setItems] = useState<Puzzle[]>([])
  const [ready, setReady] = useState(false)
  const [storageIssue, setStorageIssue] = useState<StorageIssue>(null)
  // true เฉพาะเมื่ออ่านข้อมูลเดิมสำเร็จ ถ้าอ่านพังห้ามบันทึก ไม่งั้นลิสต์ว่างจะทับคลังรูปเดิม
  const loaded = useRef(false)
  const latest = useRef(items)

  useEffect(() => {
    get<PuzzleRecord[]>(KEY)
      .then((recs) => {
        setItems(
          applySnap(recs ?? []).map((r) => ({
            ...r,
            question: r.question ?? '',
            url: URL.createObjectURL(r.blob),
            answerUrl: r.answerBlob ? URL.createObjectURL(r.answerBlob) : undefined,
          })),
        )
        loaded.current = true
      })
      .catch((e) => {
        console.error('[puzzle] load from IndexedDB failed', e)
        setStorageIssue('unavailable')
      })
      .finally(() => setReady(true))
  }, [])

  // บันทึกลง IndexedDB ทุกครั้งที่เปลี่ยนแปลง (หน่วง 250ms)
  useEffect(() => {
    latest.current = items
    if (!loaded.current) return
    const t = setTimeout(() => {
      dropSnap()
      persist(items, setStorageIssue)
    }, 250)
    return () => clearTimeout(t)
  }, [items])

  useEffect(() => {
    const flush = () => {
      if (!loaded.current) return
      writeSnap(latest.current)
      persist(latest.current, () => {})
    }
    const onHide = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  const add = useCallback(async (files: File[], defaultPieces: number): Promise<AddResult> => {
    const res: AddResult = { heic: [], failed: [] }
    for (const f of files) {
      try {
        const { blob, w, h } = await processImage(f)
        const p: Puzzle = {
          id: newId(),
          question: '',
          answer: f.name.replace(/\.[^.]+$/, ''),
          pieces: defaultPieces,
          blob,
          w,
          h,
          url: URL.createObjectURL(blob),
        }
        setItems((prev) => [...prev, p])
      } catch (e) {
        console.error(`[puzzle] add image failed: ${f.name} (type="${f.type}", ${f.size} bytes)`, e)
        ;(isHeic(f) ? res.heic : res.failed).push(f.name)
      }
    }
    return res
  }, [])

  const update = useCallback((id: string, patch: Partial<Pick<Puzzle, 'question' | 'answer' | 'pieces'>>) => {
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }, [])

  const setAnswerImage = useCallback(async (id: string, file: File) => {
    try {
      const { blob, w, h } = await processImage(file)
      const answerUrl = URL.createObjectURL(blob)
      setItems((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p
          if (p.answerUrl) URL.revokeObjectURL(p.answerUrl)
          return { ...p, answerBlob: blob, answerW: w, answerH: h, answerUrl }
        }),
      )
      return true
    } catch (e) {
      console.error(`[puzzle] answer image failed: ${file.name} (type="${file.type}", ${file.size} bytes)`, e)
      return false
    }
  }, [])

  const clearAnswerImage = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p
        if (p.answerUrl) URL.revokeObjectURL(p.answerUrl)
        return { ...p, answerBlob: undefined, answerW: undefined, answerH: undefined, answerUrl: undefined }
      }),
    )
  }, [])

  const remove = useCallback((id: string) => {
    setItems((prev) => {
      const t = prev.find((p) => p.id === id)
      if (t) {
        URL.revokeObjectURL(t.url)
        if (t.answerUrl) URL.revokeObjectURL(t.answerUrl)
      }
      return prev.filter((p) => p.id !== id)
    })
  }, [])

  const move = useCallback((from: number, to: number) => {
    setItems((prev) => arrayMove(prev, from, to))
  }, [])

  /** เรียงใหม่ตามลำดับ id ที่ให้มา (id ที่ไม่อยู่ในลิสต์ต่อท้ายตามลำดับเดิม) */
  const reorder = useCallback((ids: string[]) => {
    setItems((prev) => {
      const byId = new Map(prev.map((p) => [p.id, p]))
      const head = ids.flatMap((id) => byId.get(id) ?? [])
      const rest = prev.filter((p) => !ids.includes(p.id))
      return [...head, ...rest]
    })
  }, [])

  const setAllPieces = useCallback((n: number) => {
    setItems((prev) => prev.map((p) => ({ ...p, pieces: n })))
  }, [])

  const clear = useCallback(() => {
    setItems((prev) => {
      prev.forEach((p) => {
        URL.revokeObjectURL(p.url)
        if (p.answerUrl) URL.revokeObjectURL(p.answerUrl)
      })
      return []
    })
  }, [])

  return { items, ready, storageIssue, add, update, setAnswerImage, clearAnswerImage, remove, move, reorder, setAllPieces, clear }
}
export type PuzzleLib = ReturnType<typeof usePuzzles>

/* ---------- ความคืบหน้าของเกม (เก็บใน localStorage) ---------- */
export type Progress = Record<string, { n: number; revealed: number[]; done: boolean }>

export function loadProgress(): Progress {
  try {
    return JSON.parse(localStorage.getItem('jp-progress') ?? '{}')
  } catch {
    return {}
  }
}
export function saveProgress(p: Progress) {
  try {
    localStorage.setItem('jp-progress', JSON.stringify(p))
  } catch {
    /* ignore */
  }
}
export function loadIndex(): number {
  try {
    return Number(localStorage.getItem('jp-index') ?? 0) || 0
  } catch {
    return 0
  }
}
export function saveIndex(i: number) {
  try {
    localStorage.setItem('jp-index', String(i))
  } catch {
    /* ignore */
  }
}
export function loadDefaultPieces(): number {
  try {
    return Number(localStorage.getItem('jp-default-pieces') ?? 24) || 24
  } catch {
    return 24
  }
}
export function saveDefaultPieces(n: number) {
  try {
    localStorage.setItem('jp-default-pieces', String(n))
  } catch {
    /* ignore */
  }
}
