import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'

export default function NeuralAuraBackground({ active = true, variant = 'ops' }) {
  const canvasRef = useRef(null)
  const prefersReducedMotion = useReducedMotion()
  const animate = active && !prefersReducedMotion

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    let animationId = 0
    let width = 0
    let height = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const pointer = { x: -9999, y: -9999, active: false }
    const pulses = []

    const palette = variant === 'hero'
      ? { primary: '139, 92, 246', secondary: '56, 189, 248', accent: '52, 211, 153' }
      : { primary: '60, 228, 208', secondary: '56, 189, 248', accent: '167, 139, 250' }

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()

    const count = Math.min(32, Math.max(18, Math.floor((width * height) / 48000)))
    const nodes = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.36,
      vy: (Math.random() - 0.5) * 0.36,
      r: 1.3 + (idx % 3) * 0.65,
      tone: idx % 3 === 0 ? palette.primary : idx % 3 === 1 ? palette.secondary : palette.accent,
    }))

    const onMove = (event) => {
      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.active = true
    }

    const onLeave = () => {
      pointer.active = false
    }

    const onPulse = (event) => {
      pulses.push({
        x: event.detail?.x ?? width * 0.5,
        y: event.detail?.y ?? height * 0.45,
        radius: 16,
        maxRadius: Math.max(width, height) * 0.65,
        alpha: 0.48,
      })
    }

    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerleave', onLeave)
    window.addEventListener('signspeak-pulse', onPulse)

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height)

      // Soft ambient pointer glow
      if (pointer.active && animate) {
        const glow = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 260)
        glow.addColorStop(0, `rgba(${palette.primary}, 0.055)`)
        glow.addColorStop(0.55, `rgba(${palette.secondary}, 0.022)`)
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = glow
        ctx.fillRect(0, 0, width, height)
      }

      // Inference shockwave pulses
      for (let i = pulses.length - 1; i >= 0; i -= 1) {
        const p = pulses[i]
        p.radius += 11
        p.alpha *= 0.96
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(${palette.primary}, ${p.alpha.toFixed(3)})`
        ctx.lineWidth = 1.6
        ctx.stroke()
        if (p.radius > p.maxRadius || p.alpha < 0.01) {
          pulses.splice(i, 1)
        }
      }

      // Update and draw neural constellation nodes
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i]
        if (animate) {
          if (pointer.active) {
            const dx = pointer.x - n.x
            const dy = pointer.y - n.y
            const dist = Math.hypot(dx, dy)
            if (dist > 1 && dist < 190) {
              n.vx += (dx / dist) * 0.008
              n.vy += (dy / dist) * 0.008
            }
          }
          n.vx *= 0.992
          n.vy *= 0.992
          const speed = Math.hypot(n.vx, n.vy)
          if (speed < 0.14) {
            n.vx += (Math.random() - 0.5) * 0.03
            n.vy += (Math.random() - 0.5) * 0.03
          } else if (speed > 0.7) {
            n.vx = (n.vx / speed) * 0.7
            n.vy = (n.vy / speed) * 0.7
          }
          n.x += n.vx
          n.y += n.vy
          if (n.x < -20) n.x = width + 20
          if (n.x > width + 20) n.x = -20
          if (n.y < -20) n.y = height + 20
          if (n.y > height + 20) n.y = -20
        }

        for (let j = i + 1; j < nodes.length; j += 1) {
          const m = nodes[j]
          const dx = n.x - m.x
          const dy = n.y - m.y
          const dist = Math.hypot(dx, dy)
          if (dist < 145) {
            const alpha = (1 - dist / 145) * 0.095
            ctx.beginPath()
            ctx.moveTo(n.x, n.y)
            ctx.lineTo(m.x, m.y)
            ctx.strokeStyle = `rgba(${palette.primary}, ${alpha.toFixed(3)})`
            ctx.lineWidth = 0.8
            ctx.stroke()
          }
        }

        if (pointer.active) {
          const pdx = n.x - pointer.x
          const pdy = n.y - pointer.y
          const pdist = Math.hypot(pdx, pdy)
          if (pdist < 175) {
            const alpha = (1 - pdist / 175) * 0.17
            ctx.beginPath()
            ctx.moveTo(n.x, n.y)
            ctx.lineTo(pointer.x, pointer.y)
            ctx.strokeStyle = `rgba(${palette.secondary}, ${alpha.toFixed(3)})`
            ctx.lineWidth = 0.9
            ctx.stroke()
          }
        }

        ctx.beginPath()
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${n.tone}, 0.36)`
        ctx.fill()
      }

      if (animate) {
        animationId = window.requestAnimationFrame(drawFrame)
      }
    }

    drawFrame()

    return () => {
      window.cancelAnimationFrame(animationId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('signspeak-pulse', onPulse)
    }
  }, [animate, variant])

  return (
    <div className="neural-aura-shell" aria-hidden="true">
      <div className={`neural-orb neural-orb-1 ${animate ? 'is-animated' : ''}`}/>
      <div className={`neural-orb neural-orb-2 ${animate ? 'is-animated' : ''}`}/>
      <div className={`neural-orb neural-orb-3 ${animate ? 'is-animated' : ''}`}/>
      <canvas ref={canvasRef} className="neural-canvas"/>
    </div>
  )
}
