import { useMemo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

const LETTERS = 'ABCDEFGHIKLMNO'
const LETTER_COLOR = 'rgba(125, 211, 252, 0.85)'

function createLetters() {
  return [...LETTERS].map((letter) => {
    const direction = Math.random() < 0.5 ? 1 : -1
    const startX = direction > 0 ? -8 - Math.random() * 18 : 88 + Math.random() * 20
    const endX = direction > 0 ? 105 + Math.random() * 18 : -25 - Math.random() * 18
    const startY = Math.random() * 100

    return {
      letter,
      color: LETTER_COLOR,
      size: 14 + Math.random() * 8,
      opacity: 0.045 + Math.random() * 0.045,
      startX,
      endX,
      startY,
      endY: Math.max(0, Math.min(100, startY + (Math.random() * 24 - 12))),
      duration: 35 + Math.random() * 30,
      delay: Math.random() * 8,
      repeatDelay: 3 + Math.random() * 14,
    }
  })
}

export default function AlphabetDrift({ active }) {
  const letters = useMemo(createLetters, [])
  const prefersReducedMotion = useReducedMotion()
  const animateLetters = active && !prefersReducedMotion

  return (
    <div className="alphabet-drift-layer" aria-hidden="true">
      {letters.map((mote) => (
        <motion.span
          key={mote.letter}
          className="alphabet-drift-letter"
          style={{ color: mote.color, fontSize: `${mote.size}px` }}
          initial={{ x: `${mote.startX}vw`, y: `${mote.startY}vh`, opacity: 0 }}
          animate={animateLetters
            ? {
                x: [`${mote.startX}vw`, `${mote.endX}vw`],
                y: [`${mote.startY}vh`, `${mote.endY}vh`],
                opacity: [0, mote.opacity, mote.opacity, 0],
              }
            : { opacity: active ? 0.12 : 0 }}
          transition={animateLetters
            ? {
                duration: mote.duration,
                delay: mote.delay,
                repeat: Infinity,
                repeatDelay: mote.repeatDelay,
                ease: 'linear',
              }
            : { duration: 0.25 }}
        >
          {mote.letter}
        </motion.span>
      ))}
    </div>
  )
}
