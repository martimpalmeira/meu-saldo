"use client"

import { motion, useReducedMotion } from "motion/react"
import { useEffect } from "react"

const PIECES = 28
const COLORS = ["bg-highlight", "bg-primary", "bg-cat-3", "bg-cat-6", "bg-cat-9", "bg-positive"]

/**
 * Short, discreet confetti when a goal is achieved (spec 6.6). Nothing moves for people who
 * prefer reduced motion: the toast alone tells the news.
 */
export function Celebration({ onEnd }: { onEnd: () => void }) {
  const reduced = useReducedMotion()
  useEffect(() => {
    const timer = setTimeout(onEnd, reduced ? 0 : 1800)
    return () => clearTimeout(timer)
  }, [onEnd, reduced])
  if (reduced) return null
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {Array.from({ length: PIECES }, (_, i) => {
        // Deterministic spread, no Math.random in render.
        const x = ((i * 37) % 100) - 50
        const delay = (i % 7) * 0.04
        const rotate = (i * 53) % 360
        return (
          <motion.span
            key={i}
            className={`absolute top-1/3 left-1/2 block h-2.5 w-1.5 rounded-sm ${COLORS[i % COLORS.length]}`}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{
              x: `${x * 0.9}vw`,
              y: ["0vh", "-18vh", "55vh"],
              opacity: [1, 1, 0],
              rotate: rotate + 360,
            }}
            transition={{ duration: 1.5, delay, ease: "easeOut" }}
          />
        )
      })}
    </div>
  )
}
