import React, { useEffect, useRef, useState } from 'react'
import { SimState } from '../sim/SimState'
import startRecentChangeStream from '../ingest/EventStream'
import DebugOverlay from './DebugOverlay'

export default function StormCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const simRef = useRef<SimState | null>(null)
  const rafRef = useRef<number | null>(null)
  const lastRef = useRef<number | null>(null)

  const [status, setStatus] = useState<'disconnected'|'connecting'|'connected'|'reconnecting'>('disconnected')

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!

    function resize() {
      const dpr = window.devicePixelRatio || 1
      const rect = canvas.getBoundingClientRect()
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(rect.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize)

    simRef.current = new SimState()

    // dev key handler: press 's' to spawn a test shockwave (and a bolt)
    function onKey(e: KeyboardEvent) {
      if (!simRef.current) return
      if (e.key === 's' || e.key === 'S') {
        // choose target: hottest cell if available, otherwise center
        const hottest = Array.from(simRef.current.cellsMap.values()).sort((a,b)=>b.charge-a.charge)[0]
        const tx = hottest ? hottest.x : 0.5
        const ty = hottest ? hottest.y : 0.5
        simRef.current.spawnShock(tx, ty, 2)
        // spawn an immediate bolt for visibility
        try {
          const b = simRef.current.makeBolt({ x: tx, y: ty }, 2.5, false, hottest?.hue, hottest?.sat)
          if (b) simRef.current.bolts.push(b)
        } catch (_) {}
      }
    }
    window.addEventListener('keydown', onKey)

    // start ingest stream and forward events to simulation
    const stream = startRecentChangeStream({
      onEvent: (ev) => {
        try { simRef.current?.applyEvent(ev) } catch (err) { console.error('applyEvent error', err) }
      },
      onStatus: (s) => setStatus(s),
      includeBots: false,
    })
    stream.start()

    function frame(t: number) {
      if (lastRef.current == null) lastRef.current = t
      const dt = Math.min(0.1, (t - lastRef.current) / 1000)
      lastRef.current = t

      simRef.current!.step(dt)

      // fade background slightly to avoid accumulating circle wallpaper
      // increase alpha so the canvas returns to black faster between frames
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = 'rgba(7,9,18,0.22)'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      // draw placeholder center text and simple stats
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.font = '14px sans-serif'
      ctx.textAlign = 'center'
      const sim = simRef.current!
      const stats = `events: ${sim.eventsProcessed || 0}  /  q:${sim.eventQueue.length}  /  eps:${sim.eventsPerSec5.toFixed(2)}`
      ctx.fillText(stats, canvas.width / (window.devicePixelRatio||1) / 2, 30)

      // draw pulses
      sim.pulses.forEach(p => {
        const lifeFrac = Math.min(1, p.age / p.life)
        const alpha = 1 - lifeFrac
        const r = p.radiusStart + (p.radiusEnd - p.radiusStart) * lifeFrac
        ctx.beginPath()
        ctx.strokeStyle = `rgba(120,200,255,${alpha * 0.9})`
        ctx.lineWidth = 2
        ctx.arc(p.x * (canvas.width/(window.devicePixelRatio||1)), p.y * (canvas.height/(window.devicePixelRatio||1)), r, 0, Math.PI * 2)
        ctx.stroke()
      })

      // draw storm cells (soft rings)
      const dpr = window.devicePixelRatio || 1
      for (const cell of sim.cellsMap.values()) {
        const cx = cell.x * (canvas.width / dpr)
        const cy = cell.y * (canvas.height / dpr)
        const base = Math.min(canvas.width, canvas.height)
        const rr = cell.radius * base
        const intensity = Math.min(1, cell.charge / 4)
        // subtle breathing: radius jitter
        const t = performance.now() / 1000
        const breath = 1 + 0.06 * Math.sin(t * (0.5 + cell.angularVelocity))
        // color from cell.hue / cell.sat; brightness encodes intensity
        const hue = (cell.hue ?? 210)
        const sat = (cell.sat ?? 60)
        const light = 42 + intensity * 28 // 42..70
        // slightly lower base alpha and multiplier so rings are subtler
        const alpha = 0.04 + intensity * 0.12
        ctx.beginPath()
        ctx.strokeStyle = `hsla(${hue}, ${sat}%, ${light}%, ${alpha})`
        ctx.lineWidth = 1.5 + intensity * 2
        ctx.arc(cx, cy, rr * breath, 0, Math.PI * 2)
        ctx.stroke()
      }

      // draw bolts (afterglow first, then bright core)
      // afterglow pass
      sim.bolts.forEach(b => {
        const ag = Math.max(0, Math.min(1, (b.life + b.afterglowLife) / (b.maxLife + b.afterglowLife)))
        const hue = b.hue ?? 200
        const sat = b.sat ?? 60
        const light = 70
        ctx.beginPath()
        ctx.lineWidth = (b.thickness * 3)
        ctx.strokeStyle = `hsla(${hue}, ${Math.max(16, sat-20)}%, ${light}%, ${0.08 * ag * b.intensity})`
        for (let i = 0; i < b.points.length - 1; i++) {
          const p1 = b.points[i]
          const p2 = b.points[i+1]
          ctx.moveTo(p1.x * (canvas.width/(window.devicePixelRatio||1)), p1.y * (canvas.height/(window.devicePixelRatio||1)))
          ctx.lineTo(p2.x * (canvas.width/(window.devicePixelRatio||1)), p2.y * (canvas.height/(window.devicePixelRatio||1)))
        }
        ctx.stroke()
      })

      // bright core pass
      sim.bolts.forEach(b => {
        const alpha = Math.max(0, Math.min(1, b.life / b.maxLife))
        // bright core: white line
        ctx.beginPath()
        ctx.lineWidth = b.thickness
        ctx.strokeStyle = `rgba(255,255,255,${0.6 * alpha * b.intensity})`
        for (let i = 0; i < b.points.length - 1; i++) {
          const p1 = b.points[i]
          const p2 = b.points[i+1]
          ctx.moveTo(p1.x * (canvas.width/(window.devicePixelRatio||1)), p1.y * (canvas.height/(window.devicePixelRatio||1)))
          ctx.lineTo(p2.x * (canvas.width/(window.devicePixelRatio||1)), p2.y * (canvas.height/(window.devicePixelRatio||1)))
        }
        ctx.stroke()
        // colored glow core (low alpha)
        const hue = b.hue ?? 200
        const sat = b.sat ?? 60
        ctx.beginPath()
        ctx.lineWidth = b.thickness * 1.4
        ctx.strokeStyle = `hsla(${hue}, ${sat}%, 65%, ${0.18 * alpha * b.intensity})`
        for (let i = 0; i < b.points.length - 1; i++) {
          const p1 = b.points[i]
          const p2 = b.points[i+1]
          ctx.moveTo(p1.x * (canvas.width/(window.devicePixelRatio||1)), p1.y * (canvas.height/(window.devicePixelRatio||1)))
          ctx.lineTo(p2.x * (canvas.width/(window.devicePixelRatio||1)), p2.y * (canvas.height/(window.devicePixelRatio||1)))
        }
        ctx.stroke()
      })

      // draw shockwaves
      sim.shockwaves.forEach(s => {
        const alpha = Math.max(0, s.life / s.maxLife)
        // try to get hue from nearest cell if available
        let hue = 200
        let sat = 40
        // find cell closest to shock center
        let bestDist = Infinity
        for (const c of sim.cellsMap.values()) {
          const dx = c.x - s.x
          const dy = c.y - s.y
          const d2 = dx*dx + dy*dy
          if (d2 < bestDist) { bestDist = d2; hue = c.hue ?? hue; sat = (c.sat ?? sat) * 0.6 }
        }
        ctx.beginPath()
        ctx.strokeStyle = `hsla(${hue}, ${sat}%, 60%, ${0.22 * alpha})`
        ctx.lineWidth = 4 * alpha * s.strength
        ctx.arc(s.x * (canvas.width/(window.devicePixelRatio||1)), s.y * (canvas.height/(window.devicePixelRatio||1)), s.radius * Math.min(canvas.width, canvas.height), 0, Math.PI*2)
        ctx.stroke()
      })

      // draw sparks with trails
      sim.sparks.forEach(s => {
        const px = s.px * (canvas.width / (window.devicePixelRatio||1))
        const py = s.py * (canvas.height / (window.devicePixelRatio||1))
        const x = s.x * (canvas.width / (window.devicePixelRatio||1))
        const y = s.y * (canvas.height / (window.devicePixelRatio||1))
        const lifeFrac = Math.max(0, Math.min(1, s.life / s.maxLife))
        const hue = s.hue ?? 200
        const sat = s.sat ?? 60
        const light = 72
        ctx.beginPath()
        ctx.strokeStyle = `hsla(${hue}, ${sat}%, ${light}%, ${0.46 * lifeFrac})`
        ctx.lineWidth = 1
        ctx.moveTo(px, py)
        ctx.lineTo(x, y)
        ctx.stroke()
      })

      rafRef.current = requestAnimationFrame(frame)
    }

    rafRef.current = requestAnimationFrame(frame)

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      stream.stop()
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <>
      <canvas ref={canvasRef} />
      <DebugOverlay status={status} simRef={simRef} />
    </>
  )
}
