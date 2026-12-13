import confetti from 'canvas-confetti'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Eye, Flag, Hash, Maximize, RotateCcw } from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import Board, { useFit } from './Board'
import { gridFor } from './jigsaw'
import { PAPERS } from './paper'
import { DEFAULT_QUESTION, loadProgress, saveIndex, saveProgress, type Progress, type Puzzle } from './store'

interface Props {
  puzzles: Puzzle[]
  startIndex: number
  onExit: () => void
}

const EASE = [0.22, 1, 0.36, 1] as const
const Num = ({ children }: { children: React.ReactNode }) => (
  <span className="font-display tabular-nums">{children}</span>
)

function celebrate() {
  const end = Date.now() + 900
  const colors = [...PAPERS]
  // เศษกระดาษสี่เหลี่ยมสีสด ไม่ใช่พลุวิบวับ
  const base = { colors, shapes: ['square' as const], scalar: 1.3, ticks: 220, gravity: 0.9 }
  const frame = () => {
    confetti({ ...base, particleCount: 6, angle: 60, spread: 65, origin: { x: 0, y: 0.75 } })
    confetti({ ...base, particleCount: 6, angle: 120, spread: 65, origin: { x: 1, y: 0.75 } })
    if (Date.now() < end) requestAnimationFrame(frame)
  }
  frame()
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(() => {})
}

export default function Play({ puzzles, startIndex, onExit }: Props) {
  const [idx, setIdx] = useState(Math.min(startIndex, puzzles.length - 1))
  const [prog, setProg] = useState<Progress>(loadProgress)
  const [wave, setWave] = useState(false)
  const [showNumbers, setShowNumbers] = useState(true)

  const p = puzzles[idx]
  const { cols, rows } = gridFor(p.pieces, p.w / p.h)
  const total = cols * rows
  const saved = prog[p.id]
  const entry = saved && saved.n === total ? saved : { n: total, revealed: [] as number[], done: false }
  const revealed = useMemo(() => new Set(entry.revealed), [entry.revealed])
  const isLast = idx === puzzles.length - 1
  const { ref, size } = useFit(p.w / p.h)
  const { ref: aRef, size: aSize } = useFit(p.answerW && p.answerH ? p.answerW / p.answerH : 1)
  const [answerShown, setAnswerShown] = useState(false)

  const commit = useCallback(
    (next: { revealed: number[]; done: boolean }) => {
      setProg((prev) => {
        const out = { ...prev, [p.id]: { n: total, ...next } }
        saveProgress(out)
        return out
      })
    },
    [p.id, total],
  )

  useEffect(() => saveIndex(idx), [idx])

  const revealPiece = (i: number) => {
    if (entry.done || revealed.has(i)) return
    setWave(false)
    commit({ revealed: [...entry.revealed, i], done: false })
  }

  const revealAll = useCallback(() => {
    setWave(true)
    // รูปเฉลยลอยเข้ามาหลังชิ้นจิ๊กซอปลิวออกหมด
    setAnswerShown(false)
    setTimeout(() => setAnswerShown(true), 1100)
    commit({ revealed: Array.from({ length: total }, (_, i) => i), done: true })
    setTimeout(celebrate, 450)
  }, [commit, total])

  const resetCurrent = () => {
    setWave(false)
    commit({ revealed: [], done: false })
  }

  const go = useCallback(
    (to: number) => {
      if (to < 0 || to >= puzzles.length) return
      setWave(false)
      setIdx(to)
    },
    [puzzles.length],
  )

  const primary = useCallback(() => {
    if (!entry.done) revealAll()
    else if (!isLast) go(idx + 1)
    else onExit()
  }, [entry.done, isLast, idx, go, revealAll, onExit])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // ชิ้นจิ๊กซอจัดการ Enter/Space ของตัวเองและเรียก preventDefault ไว้ (เช็กคลาสอย่างเดียวไม่พอ
      // เพราะ React ลบคลาส .piece ไปแล้วก่อนถึง listener นี้) และไม่ทำซ้ำตอนกดปุ่มค้าง
      if (e.defaultPrevented || e.repeat || (e.target as Element | null)?.closest?.('.piece')) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        primary()
      } else if (e.key === 'ArrowRight') go(idx + 1)
      else if (e.key === 'ArrowLeft') go(idx - 1)
      else if (e.key.toLowerCase() === 'f') toggleFullscreen()
      else if (e.key.toLowerCase() === 'n') setShowNumbers((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [primary, go, idx])

  const doneCount = puzzles.filter((q) => prog[q.id]?.done).length

  // เปิดดูภาพที่เฉลยไว้แล้ว (ไม่ใช่เพิ่งกดเฉลย) ให้แสดงรูปเฉลยทันที
  const showAnswerImage = entry.done && !!p.answerUrl && (answerShown || !wave)
  const question = p.question?.trim() || DEFAULT_QUESTION
  const qSize = question.length > 70 ? 'text-xl sm:text-2xl' : question.length > 36 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
  const answerWords = (p.answer || '—').split(/\s+/).filter(Boolean)

  return (
    <div className="flex h-full flex-col px-6 pb-4 pt-4 sm:px-8">
      {/* แถบบน */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div>
          <button className="btn btn-ghost h-10 gap-2 px-3 text-sm" onClick={onExit}>
            <ArrowLeft size={16} strokeWidth={2} />
            ตั้งค่า
          </button>
        </div>
        <div className="sheet -rotate-1 px-4 py-1 text-base text-ink2">
          ภาพที่ <span className="font-display text-xl tabular-nums text-ink">{idx + 1}</span> /{' '}
          <Num>{puzzles.length}</Num>
        </div>
        <div className="flex justify-end gap-2">
          <button
            className={`btn h-10 w-10 ${showNumbers ? 'bg-sun' : 'btn-ghost'}`}
            onClick={() => setShowNumbers((v) => !v)}
            aria-pressed={showNumbers}
            title="แสดง/ซ่อนเลขชิ้น (N)"
            aria-label="แสดงหรือซ่อนเลขชิ้น"
          >
            <Hash size={16} strokeWidth={2} />
          </button>
          <button className="btn btn-ghost h-10 w-10" onClick={toggleFullscreen} title="เต็มจอ (F)" aria-label="เต็มจอ">
            <Maximize size={16} strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* กระดาน (+ รูปเฉลยข้างกระดานเมื่อเฉลยแล้ว) */}
      <div className="my-6 flex min-h-0 flex-1 gap-10 max-md:flex-col max-md:gap-6">
        <div
          ref={ref}
          className={`flex min-h-0 min-w-0 items-center justify-center ${showAnswerImage ? 'flex-[3]' : 'flex-1'}`}
        >
          {size.w > 0 && (
            <AnimatePresence mode="wait">
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 12, rotate: -1.5 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: EASE }}
              >
                <Board
                  puzzle={p}
                  width={size.w}
                  height={size.h}
                  revealed={revealed}
                  wave={wave}
                  showNumbers={showNumbers}
                  onReveal={revealPiece}
                />
              </motion.div>
            </AnimatePresence>
          )}
        </div>
        {/* ติดตั้งไว้ตลอดเพื่อให้วัดขนาดได้ แต่ซ่อนจนกว่าจะเฉลย */}
        <div
          ref={aRef}
          className={`min-h-0 min-w-0 items-center justify-center ${showAnswerImage ? 'flex flex-[2]' : 'hidden'}`}
        >
          {showAnswerImage && aSize.w > 0 && (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, x: 90, rotate: 14, scale: 0.85 }}
              animate={{ opacity: 1, x: 0, rotate: 3, scale: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 20 }}
              className="relative border-[3px] border-ink bg-white p-2 pb-7 shadow-hard-lg"
            >
              <img
                src={p.answerUrl}
                alt={`รูปเฉลย: ${p.answer}`}
                style={{ width: aSize.w * 0.84, height: aSize.h * 0.84 }}
                className="block object-cover"
              />
              <span className="absolute inset-x-0 bottom-1.5 text-center font-display text-xs text-ink3">รูปเฉลย</span>
              <span className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-3" />
            </motion.div>
          )}
        </div>
      </div>

      {/* คำถาม / คำตอบ */}
      <div className="flex h-36 flex-col items-center justify-center text-center">
        <AnimatePresence mode="wait">
          {entry.done ? (
            <motion.div
              key={p.id + 'a'}
              className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2"
              role="group"
              aria-label="คำตอบ"
            >
              {/* ตัดเป็นแผ่นทีละคำ (ไม่ตัดทีละตัวอักษร เพราะสระ/วรรณยุกต์ไทยจะแตก) */}
              {answerWords.map((w, i) => (
                <Fragment key={i}>
                  {i > 0 && ' '}
                  <motion.span
                    initial={{ opacity: 0, scale: 1.7, rotate: i % 2 ? 8 : -8, y: -30 }}
                    animate={{ opacity: 1, scale: 1, rotate: i % 2 ? 1.5 : -2, y: 0 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 20, delay: 0.5 + i * 0.18 }}
                    className="inline-block rounded-[6px] border-[3px] border-ink px-4 py-0.5 font-display text-4xl font-semibold leading-[1.5] shadow-[5px_5px_0_var(--color-ink)] sm:text-5xl"
                    style={{ background: PAPERS[(i * 2 + (p.answer.length % 5)) % PAPERS.length] }}
                  >
                    {w}
                  </motion.span>
                </Fragment>
              ))}
            </motion.div>
          ) : (
            <motion.div
              key={p.id + 'q'}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE }}
            >
              <div className={`mx-auto max-w-4xl text-balance font-display font-medium leading-snug ${qSize}`}>{question}</div>
              <div className="mt-2 inline-block rotate-1 rounded-[4px] border-2 border-ink bg-sun px-3 py-0.5 text-sm font-medium">
                เปิดแล้ว <Num>{revealed.size}</Num> / <Num>{total}</Num> ชิ้น
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ปุ่มควบคุม */}
      <div className="flex items-center justify-center gap-3">
        <button className="btn btn-ghost h-11 w-11" disabled={idx === 0} onClick={() => go(idx - 1)} aria-label="ย้อนไปภาพก่อน">
          <ChevronLeft size={20} strokeWidth={2} />
        </button>
        <button className="btn btn-ghost h-11 px-4 text-sm" onClick={resetCurrent} disabled={!revealed.size}>
          <RotateCcw size={16} strokeWidth={2} />
          ปิดใหม่
        </button>
        <button className="btn btn-primary h-14 min-w-48 px-7 text-xl" onClick={primary}>
          {!entry.done ? (
            <>
              <Eye size={20} strokeWidth={2} />
              เฉลย
            </>
          ) : isLast ? (
            <>
              <Flag size={20} strokeWidth={2} />
              จบเกม
            </>
          ) : (
            <>
              ภาพถัดไป
              <ArrowRight size={20} strokeWidth={2} />
            </>
          )}
        </button>
        <button className="btn btn-ghost h-11 w-11" disabled={isLast} onClick={() => go(idx + 1)} aria-label="ข้ามไปภาพต่อไป">
          <ChevronRight size={20} strokeWidth={2} />
        </button>
      </div>

      {/* ท้ายจอ: ความคืบหน้า + คีย์ลัด ในแถวเดียว */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t-2 border-dashed border-ink/30 pt-3 text-[13px] text-ink2">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            {puzzles.map((q, i) => (
              <button
                key={q.id}
                onClick={() => go(i)}
                aria-label={`ภาพที่ ${i + 1}`}
                aria-current={i === idx}
                className={`h-4 w-4 rounded-[3px] border-2 border-ink transition-transform duration-150 hover:-translate-y-0.5 ${
                  i === idx ? 'bg-tomato' : prog[q.id]?.done ? 'bg-mint' : 'bg-card'
                }`}
                style={{ transform: i === idx ? 'rotate(8deg) scale(1.2)' : undefined }}
              />
            ))}
          </div>
          <span>
            เฉลยแล้ว <Num>{doneCount}</Num>/<Num>{puzzles.length}</Num>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">Space</kbd> เฉลย / ถัดไป
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">←</kbd>
            <kbd className="kbd">→</kbd> เปลี่ยนภาพ
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">F</kbd> เต็มจอ
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">N</kbd> เลขชิ้น
          </span>
        </div>
      </div>
    </div>
  )
}
