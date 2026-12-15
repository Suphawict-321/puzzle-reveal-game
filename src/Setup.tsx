import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AnimatePresence, motion } from 'framer-motion'
import { GripVertical, ImagePlus, Play, Scissors, Shuffle, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PROBLEMS, alertAddResult, alertProblem } from './alert'
import { IMAGE_ACCEPT, isHeic, isImageFile } from './image'
import { gridFor } from './jigsaw'
import { PAPERS } from './paper'
import { DEFAULT_QUESTION, loadDefaultPieces, saveDefaultPieces, type Puzzle, type PuzzleLib } from './store'

interface Props {
  lib: PuzzleLib
  hasProgress: boolean
  resumeIndex: number
  onStart: () => void
  onResume: () => void
}

const EASE = [0.22, 1, 0.36, 1] as const
/** สุ่มลำดับด้วย Fisher-Yates และรับประกันว่าไม่เหมือนลำดับเดิม (เมื่อมีมากกว่า 1 รายการ) */
function shuffledIds(ids: string[]) {
  const out = [...ids]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  if (out.length > 1 && out.every((id, i) => id === ids[i])) out.push(out.shift()!)
  return out
}

const Num = ({ children }: { children: React.ReactNode }) => (
  <span className="font-display tabular-nums">{children}</span>
)

export default function Setup({ lib, hasProgress, resumeIndex, onStart, onResume }: Props) {
  const { items } = lib
  const [defPieces, setDefPieces] = useState(loadDefaultPieces)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)

  // บันทึกลงเครื่องไม่ได้: เด้งเตือนครั้งเดียวต่อสาเหตุ ส่วนแถบเตือนด้านล่างค้างไว้จนกว่าจะบันทึกได้
  const warned = useRef<string | null>(null)
  useEffect(() => {
    if (lib.storageIssue && warned.current !== lib.storageIssue) alertProblem(PROBLEMS.storage(lib.storageIssue), 'warning')
    warned.current = lib.storageIssue
  }, [lib.storageIssue])
  // เก็บลำดับก่อน/หลังสุ่มไว้ย้อนกลับ ปุ่มย้อนใช้ได้เฉพาะตอนที่คิวยังเรียงตามผลสุ่มอยู่เท่านั้น
  const [shuffle, setShuffle] = useState<{ before: string[]; after: string[] } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const totalPieces = items.reduce((sum, p) => {
    const g = gridFor(p.pieces, p.w / p.h)
    return sum + g.cols * g.rows
  }, 0)

  const addFiles = async (list: FileList | File[] | null) => {
    const all = Array.from(list ?? [])
    const files = all.filter(isImageFile)
    const skipped = all.filter((f) => !isImageFile(f)).map((f) => f.name)
    if (!all.length) return
    let res = { heic: [] as string[], failed: [] as string[] }
    if (files.length) {
      setBusy(true)
      res = await lib.add(files, defPieces)
      setBusy(false)
    }
    const problems = [
      ...(skipped.length ? [PROBLEMS.notImage(skipped)] : []),
      ...(res.heic.length ? [PROBLEMS.heic(res.heic)] : []),
      ...(res.failed.length ? [PROBLEMS.broken(res.failed)] : []),
    ]
    alertAddResult(files.length - res.heic.length - res.failed.length, all.length, problems)
  }

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    const from = items.findIndex((p) => p.id === e.active.id)
    const to = items.findIndex((p) => p.id === e.over!.id)
    lib.move(from, to)
  }

  const changeDefault = (n: number) => {
    setDefPieces(n)
    saveDefaultPieces(n)
  }

  const empty = items.length === 0
  const ids = items.map((p) => p.id)
  const canUndo = !!shuffle && shuffle.after.length === ids.length && shuffle.after.every((id, i) => id === ids[i])

  const doShuffle = () => {
    const after = shuffledIds(ids)
    setShuffle({ before: ids, after })
    lib.reorder(after)
  }
  const undoShuffle = () => {
    if (!shuffle) return
    lib.reorder(shuffle.before)
    setShuffle(null)
  }

  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col px-6 pb-32 pt-8">
      {/* โลโก้: คำสองคำบนกระดาษคนละสี */}
      <div className="mb-10 flex items-center gap-2 font-display text-lg">
        <span className="-rotate-3 rounded-[4px] border-2 border-ink bg-sky px-2.5 py-0.5 shadow-[3px_3px_0_var(--color-ink)]">
          Puzzle
        </span>
        <span className="rotate-2 rounded-[4px] border-2 border-ink bg-pink px-2.5 py-0.5 shadow-[3px_3px_0_var(--color-ink)]">
          Reveal
        </span>
      </div>

      <header className="mb-8">
        <h1 className="font-display text-5xl font-semibold leading-[1.45]">
          <span className="-rotate-1 box-decoration-clone bg-sun px-3">ตั้งค่าเกม</span>
        </h1>
        <p className="mt-3 text-base text-ink2">เปิดจิ๊กซอทีละชิ้น แล้วทายว่าภาพนี้คือที่ไหน</p>
      </header>

      {/* ที่วางรูป: ใหญ่เมื่อยังไม่มีรูป เตี้ยลงเมื่อมีรูปแล้ว */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          addFiles(e.dataTransfer.files)
        }}
        onClick={() => fileRef.current?.click()}
        className={`cursor-pointer rounded-md border-2 border-dashed border-ink text-center transition-colors duration-150 ${
          empty ? 'px-6 py-14' : 'flex items-center justify-center gap-3 px-6 py-4'
        } ${over ? 'bg-sun' : 'bg-card hover:bg-sun/40'}`}
      >
        <input
          ref={fileRef}
          type="file"
          accept={IMAGE_ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            addFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <span
          className={`inline-grid place-items-center rounded-full border-2 border-ink bg-tomato shadow-[3px_3px_0_var(--color-ink)] ${
            empty ? 'mb-4 h-14 w-14' : 'h-9 w-9'
          }`}
        >
          <Scissors size={empty ? 26 : 18} strokeWidth={2} />
        </span>
        <div>
          <div className="font-display text-lg">
            {busy ? 'กำลังเตรียมรูป' : empty ? 'ลากรูปมาวางที่นี่ หรือคลิกเพื่อเลือกรูป' : 'เพิ่มรูป'}
          </div>
          {empty && <div className="mt-1 text-sm text-ink3">เลือกได้หลายรูปพร้อมกัน เพิ่มทีหลังได้ตลอด</div>}
        </div>
      </div>
      {lib.storageIssue && (
        <p role="alert" className="mt-3 rounded-md border-2 border-danger bg-card px-3 py-2 text-sm font-medium text-danger">
          {PROBLEMS.storage(lib.storageIssue).title}: {PROBLEMS.storage(lib.storageIssue).detail}{' '}
          <button className="underline" onClick={() => alertProblem(PROBLEMS.storage(lib.storageIssue!), 'warning')}>
            ดูวิธีแก้
          </button>
        </p>
      )}

      {/* ค่าเริ่มต้น */}
      <div className="sheet mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
        <div className="min-w-48 flex-1">
          <div className="mb-2 flex justify-between text-sm">
            <span className="text-ink2">จำนวนจิ๊กซอเริ่มต้นของรูปที่เพิ่มใหม่</span>
            <span>
              <Num>{defPieces}</Num> ชิ้น
            </span>
          </div>
          <input
            type="range"
            min={6}
            max={150}
            value={defPieces}
            onChange={(e) => changeDefault(Number(e.target.value))}
            className="w-full"
            aria-label="จำนวนจิ๊กซอเริ่มต้น"
          />
        </div>
        <button className="btn btn-ghost h-10 px-4 text-sm" disabled={empty} onClick={() => lib.setAllPieces(defPieces)}>
          ใช้กับทุกรูป
        </button>
      </div>

      {/* คิวรูป */}
      <div className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl">
            คิวรูป
            <span className="grid h-8 min-w-8 rotate-3 place-items-center rounded-full border-2 border-ink bg-mint px-2 text-base shadow-[2px_2px_0_var(--color-ink)]">
              {items.length}
            </span>
          </h2>
          {!empty && (
            <div className="flex items-center gap-3">
              <button
                className={`btn h-9 gap-1.5 px-3 text-sm ${canUndo ? 'btn-ghost' : 'bg-sun'}`}
                disabled={items.length < 2}
                onClick={doShuffle}
              >
                <Shuffle size={16} strokeWidth={2} />
                {canUndo ? 'สุ่มอีกที' : 'สุ่มลำดับ'}
              </button>
              {canUndo && (
                <button className="btn btn-ghost h-9 gap-1.5 px-3 text-sm" onClick={undoShuffle}>
                  <Undo2 size={16} strokeWidth={2} />
                  ย้อนกลับ
                </button>
              )}
              <button
                className="text-sm text-ink3 underline decoration-dotted underline-offset-4 transition-colors duration-150 hover:text-danger"
                onClick={() => confirm('ลบรูปทั้งหมดออกจากคิว?') && lib.clear()}
              >
                ลบทั้งหมด
              </button>
            </div>
          )}
        </div>

        {empty ? (
          <p className="rounded-md border-2 border-dashed border-ink/40 px-5 py-8 text-center text-sm text-ink3">
            ยังไม่มีรูป เพิ่มรูปด้านบน แล้วตั้งคำถาม ข้อความเฉลย และจำนวนจิ๊กซอของแต่ละรูป
          </p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={items.map((p) => p.id)} strategy={verticalListSortingStrategy}>
              <ul className="space-y-4">
                <AnimatePresence initial={false}>
                  {items.map((p, i) => (
                    <Row key={p.id} p={p} index={i} lib={lib} />
                  ))}
                </AnimatePresence>
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* แถบเริ่มเกม */}
      <div className="fixed inset-x-0 bottom-0 border-t-2 border-ink bg-card">
        <div className="mx-auto flex h-20 max-w-3xl items-center justify-between gap-4 px-6">
          <div className="text-sm text-ink2">
            {empty ? (
              'ยังไม่มีรูปในคิว'
            ) : (
              <>
                <Num>{items.length}</Num> รูป · รวม <Num>{totalPieces}</Num> ชิ้น
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            {hasProgress && !empty && (
              <button className="btn btn-ghost h-11 px-5" onClick={onResume}>
                เล่นต่อ (ภาพที่ <Num>{Math.min(resumeIndex + 1, items.length)}</Num>)
              </button>
            )}
            <button
              className={`btn h-11 px-6 text-base ${hasProgress ? 'btn-ghost' : 'btn-primary'}`}
              disabled={empty}
              onClick={onStart}
            >
              {hasProgress ? 'เริ่มใหม่ตั้งแต่ภาพแรก' : 'เริ่มเกม'}
              {!hasProgress && <Play size={16} strokeWidth={2} fill="currentColor" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Row({ p, index, lib }: { p: Puzzle; index: number; lib: PuzzleLib }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id })
  const { cols, rows } = gridFor(p.pieces, p.w / p.h)
  const tilt = [-2, 1.5, -1, 2][index % 4]

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={`sheet flex items-center gap-3 p-3 pr-3 ${isDragging ? 'shadow-hard-lg' : ''}`}
    >
      <button
        {...attributes}
        {...listeners}
        aria-label="ลากเพื่อเรียงลำดับ"
        className="grid h-10 w-6 shrink-0 cursor-grab touch-none place-items-center text-ink3 transition-colors duration-150 hover:text-ink active:cursor-grabbing"
      >
        <GripVertical size={18} strokeWidth={2} />
      </button>

      {/* รูปแบบโพลารอยด์ แปะเทป เอียงเล็กน้อย */}
      <div
        className="relative shrink-0 border-2 border-ink bg-white p-1 pb-3 shadow-[2px_2px_0_var(--color-ink)]"
        style={{ transform: `rotate(${tilt}deg)` }}
      >
        <img src={p.url} alt="" className="h-[72px] w-[104px] object-cover" />
        <span className="tape -top-2 left-1/2 h-4 w-12 -translate-x-1/2 rotate-2" />
        <span
          className="absolute -left-3 -top-3 grid h-7 min-w-7 place-items-center rounded-full border-2 border-ink px-1 font-display text-sm tabular-nums"
          style={{ background: PAPERS[index % PAPERS.length] }}
        >
          {index + 1}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="relative">
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 -rotate-3 rounded-[3px] border-2 border-ink bg-sky px-1.5 font-display text-xs leading-5">
            ถาม
          </span>
          <input
            value={p.question}
            onChange={(e) => lib.update(p.id, { question: e.target.value })}
            placeholder={DEFAULT_QUESTION}
            aria-label={`คำถามภาพที่ ${index + 1}`}
            className="h-10 w-full rounded-[6px] border-2 border-ink bg-white pl-14 pr-3 text-base placeholder:text-ink3 focus:bg-sun/25"
          />
        </div>
        <div className="relative">
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 rotate-2 rounded-[3px] border-2 border-ink bg-mint px-1.5 font-display text-xs leading-5">
            ตอบ
          </span>
          <input
            value={p.answer}
            onChange={(e) => lib.update(p.id, { answer: e.target.value })}
            placeholder="ข้อความเฉลย เช่น วัดอรุณ กรุงเทพ"
            aria-label={`ข้อความเฉลยภาพที่ ${index + 1}`}
            className="h-10 w-full rounded-[6px] border-2 border-ink bg-white pl-14 pr-3 text-base placeholder:text-ink3 focus:bg-sun/25"
          />
        </div>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={6}
            max={150}
            value={p.pieces}
            onChange={(e) => lib.update(p.id, { pieces: Number(e.target.value) })}
            className="min-w-0 flex-1"
            aria-label={`จำนวนจิ๊กซอภาพที่ ${index + 1}`}
          />
          <span className="w-32 shrink-0 text-right text-sm text-ink2">
            <Num>
              {cols}×{rows} = <span className="text-ink">{cols * rows}</span>
            </Num>{' '}
            ชิ้น
          </span>
        </div>
      </div>

      <AnswerSlot p={p} index={index} lib={lib} />

      <button
        onClick={() => lib.remove(p.id)}
        aria-label={`ลบภาพที่ ${index + 1}`}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-[6px] text-ink3 transition-colors duration-150 hover:bg-tomato/25 hover:text-danger"
      >
        <X size={18} strokeWidth={2} />
      </button>
    </motion.li>
  )
}

/** ช่องรูปเฉลย (ไม่บังคับ): กดหรือลากรูปมาวาง */
function AnswerSlot({ p, index, lib }: { p: Puzzle; index: number; lib: PuzzleLib }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [over, setOver] = useState(false)

  const pick = async (f?: File | null) => {
    if (!f) return
    if (!isImageFile(f)) return void alertProblem(PROBLEMS.notImage([f.name]))
    setBusy(true)
    setFailed(false)
    const ok = await lib.setAnswerImage(p.id, f)
    setFailed(!ok)
    setBusy(false)
    if (!ok) alertProblem(isHeic(f) ? PROBLEMS.heic([f.name]) : PROBLEMS.broken([f.name]))
  }

  return (
    <div className="shrink-0 text-center">
      <input
        ref={fileRef}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        aria-label={`เลือกรูปเฉลยภาพที่ ${index + 1}`}
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {p.answerUrl ? (
        <div className="relative">
          <button
            onClick={() => fileRef.current?.click()}
            aria-label={`เปลี่ยนรูปเฉลยภาพที่ ${index + 1}`}
            className="block rotate-2 border-2 border-ink bg-white p-1 pb-2.5 shadow-[2px_2px_0_var(--color-ink)]"
          >
            <img src={p.answerUrl} alt="" className="h-12 w-16 object-cover" />
          </button>
          <button
            onClick={() => lib.clearAnswerImage(p.id)}
            aria-label={`ลบรูปเฉลยภาพที่ ${index + 1}`}
            className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full border-2 border-ink bg-card transition-colors duration-150 hover:bg-tomato"
          >
            <X size={12} strokeWidth={3} />
          </button>
        </div>
      ) : (
        <button
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            pick(e.dataTransfer.files[0])
          }}
          aria-label={`เพิ่มรูปเฉลยภาพที่ ${index + 1}`}
          className={`flex h-[62px] w-[76px] flex-col items-center justify-center gap-0.5 rounded-md border-2 border-dashed border-ink text-xs transition-colors duration-150 ${
            over ? 'bg-sun' : 'bg-card hover:bg-sun/40'
          }`}
        >
          <ImagePlus size={18} strokeWidth={2} />
          เพิ่ม
        </button>
      )}
      <div className={`mt-1 text-[11px] ${failed ? 'text-danger' : 'text-ink3'}`}>
        {failed ? 'ไม่สำเร็จ' : busy ? 'กำลังเตรียม' : 'รูปเฉลย'}
      </div>
    </div>
  )
}
