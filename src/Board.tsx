import { motion } from 'framer-motion'
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { buildPieces, gridFor, hashString } from './jigsaw'
import { INK, PAPERS } from './paper'
import type { Puzzle } from './store'

/** คำนวณขนาดสูงสุดที่พอดีกับพื้นที่ โดยคงสัดส่วนรูป */
export function useFit(aspect: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const calc = () => {
      const cw = el.clientWidth
      const ch = el.clientHeight
      let w = cw
      let h = cw / aspect
      if (h > ch) {
        h = ch
        w = ch * aspect
      }
      setSize({ w: Math.floor(w), h: Math.floor(h) })
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    return () => ro.disconnect()
  }, [aspect])
  return { ref, size }
}

interface Props {
  puzzle: Puzzle
  width: number
  height: number
  revealed: Set<number>
  wave: boolean
  showNumbers: boolean
  onReveal: (i: number) => void
}

const W = 1000
const EASE = [0.22, 1, 0.36, 1] as const

export default function Board({ puzzle, width, height, revealed, wave, showNumbers, onReveal }: Props) {
  const uid = useId().replace(/:/g, '')
  const H = Math.round((W * puzzle.h) / puzzle.w)
  const { cols, rows } = gridFor(puzzle.pieces, puzzle.w / puzzle.h)
  const cell = Math.min(W / cols, H / rows)
  const pieces = useMemo(
    () => buildPieces(cols, rows, W, H, hashString(puzzle.id)),
    [cols, rows, H, puzzle.id],
  )

  // สีกระดาษ ลายพิมพ์ และทิศที่ชิ้นจะปลิวออก: กำหนดจาก id ของภาพ จึงไม่เปลี่ยนเมื่อวาดใหม่
  const looks = useMemo(() => {
    const out: { color: string; pattern: number; rot: number; dx: number; dy: number }[] = []
    pieces.forEach((p, i) => {
      const h = hashString(`${puzzle.id}:${i}`)
      let c = h % PAPERS.length
      const left = p.col > 0 ? out[i - 1].color : ''
      const up = p.row > 0 ? out[i - cols].color : ''
      while (PAPERS[c] === left || PAPERS[c] === up) c = (c + 1) % PAPERS.length
      const s = ((h >>> 8) % 200) / 100 - 1 // -1..1
      out.push({
        color: PAPERS[c],
        pattern: (h >>> 16) % 3, // 0 เรียบ, 1 จุด, 2 ลายเฉียง
        rot: s * 110,
        dx: s * 90,
        dy: -90 - ((h >>> 20) % 80),
      })
    })
    return out
  }, [pieces, cols, puzzle.id])

  const fontSize = cell * 0.3
  const lift = Math.min(Math.max(cell * 0.035, 3), 9)
  const dot = cell / 3.4
  const stripe = cell / 5

  return (
    <div className="relative" style={{
        width,
        height,
        transform: 'rotate(-0.5deg)',
        transition: 'width 500ms var(--ease-soft), height 500ms var(--ease-soft)',
      }}>
      <div
        className="absolute inset-0 overflow-hidden rounded-[6px]"
        style={{ boxShadow: `0 0 0 3px ${INK}, 9px 9px 0 3px ${INK}` }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-full w-full select-none">
          <defs>
            <pattern id={`${uid}-dots`} width={dot} height={dot} patternUnits="userSpaceOnUse">
              <circle cx={dot / 2} cy={dot / 2} r={dot * 0.13} fill={INK} fillOpacity="0.17" />
            </pattern>
            <pattern
              id={`${uid}-stripes`}
              width={stripe}
              height={stripe}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={stripe * 0.32} height={stripe} fill={INK} fillOpacity="0.1" />
            </pattern>
          </defs>
          <image href={puzzle.url} x="0" y="0" width={W} height={H} preserveAspectRatio="none" />
          {pieces.map((p) => {
            const open = revealed.has(p.index)
            const look = looks[p.index]
            const dist = Math.hypot(p.cx - W / 2, p.cy - H / 2) / Math.hypot(W / 2, H / 2)
            return (
              <motion.g
                key={p.index}
                className={open ? undefined : 'piece'}
                role={open ? undefined : 'button'}
                tabIndex={open ? -1 : 0}
                aria-label={open ? undefined : `เปิดชิ้นที่ ${p.index + 1}`}
                aria-hidden={open || undefined}
                style={{ transformBox: 'fill-box', transformOrigin: 'center', pointerEvents: open ? 'none' : 'auto' }}
                initial={false}
                animate={
                  open
                    ? { opacity: 0, scale: 0.55, rotate: look.rot, x: look.dx, y: look.dy }
                    : { opacity: 1, scale: 1, rotate: 0, x: 0, y: 0 }
                }
                transition={{ duration: open ? 0.65 : 0.25, delay: open && wave ? dist * 0.9 : 0, ease: EASE }}
                onClick={() => onReveal(p.index)}
                onKeyDown={(e) => {
                  if (!open && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    onReveal(p.index)
                  }
                }}
              >
                <path className="shade" d={p.d} transform={`translate(${-lift} ${lift})`} />
                <path className="cover" d={p.d} fill={look.color} />
                {look.pattern === 1 && <path d={p.d} fill={`url(#${uid}-dots)`} pointerEvents="none" />}
                {look.pattern === 2 && <path d={p.d} fill={`url(#${uid}-stripes)`} pointerEvents="none" />}
                <path className="hl" d={p.d} />
                {showNumbers && (
                  <text
                    className="num"
                    x={p.cx}
                    y={p.cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={fontSize}
                    pointerEvents="none"
                  >
                    {p.index + 1}
                  </text>
                )}
              </motion.g>
            )
          })}
        </svg>
      </div>
      <span className="tape -left-5 -top-2 -rotate-[32deg]" />
      <span className="tape -right-5 -top-2 rotate-[28deg]" />
    </div>
  )
}
