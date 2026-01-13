import React, { useEffect, useState } from 'react'
import type { SimState } from '../sim/SimState'

export default function DebugOverlay({ status, simRef }: { status: string, simRef: React.RefObject<SimState | null> }) {
  const [state, setState] = useState({
    eventsTotal: 0,
    eps5: 0,
    qlen: 0,
    last: null as null | { title: string; bot?: boolean; delta?: number; timestamp: number }
  })

  useEffect(() => {
    let mounted = true
    const iv = setInterval(() => {
      const sim = simRef.current
      if (!mounted) return
      if (!sim) {
        setState(s => ({ ...s, eventsTotal: 0, eps5: 0, qlen: 0, last: null }))
        return
      }
      const last = sim.eventQueue.length ? sim.eventQueue[sim.eventQueue.length - 1] : null
      setState({ eventsTotal: sim.eventsProcessed, eps5: sim.eventsPerSec5, qlen: sim.eventQueue.length, last })
    }, 250)
    return () => { mounted = false; clearInterval(iv) }
  }, [simRef])

  const last = state.last
  
  return (
    <div style={overlayStyle}>
      <div style={{fontWeight:700}}>Ingress</div>
      <div>Status: <b>{status}</b></div>
      <div>Events total: {state.eventsTotal}</div>
      <div>Events/sec (5s): {state.eps5.toFixed(2)}</div>
      <div>Queue: {state.qlen}</div>
      <div>Storm cells: {simRef.current ? simRef.current.cellsMap.size : 0}</div>
      <div>Bolts: {simRef.current ? simRef.current.bolts.length : 0}  Shockwaves: {simRef.current ? simRef.current.shockwaves.length : 0}</div>
      <div style={{opacity:0.8, fontSize:12}}>Created bolts: {simRef.current ? (simRef.current as any)._debugBoltsCreated ?? 0 : 0}  shocks: {simRef.current ? (simRef.current as any)._debugShockCreated ?? 0 : 0}</div>
      {(() => {
        const hottest = simRef.current ? (Array.from(simRef.current.cellsMap.values()).sort((a,b)=>b.charge-a.charge)[0]) : undefined
        const title = hottest ? hottest.title : '—'
        let swatch: React.CSSProperties = { display: 'inline-block', width: 18, height: 12, marginLeft: 8, verticalAlign: 'middle', borderRadius: 3, boxShadow: '0 1px 6px rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.06)' }
        if (hottest && typeof hottest.hue === 'number') {
          const hue = Math.round(hottest.hue)
          const sat = Math.round(hottest.sat ?? 56)
          const light = Math.min(68, Math.round(36 + (hottest.charge || 0) * 12))
          swatch = { ...swatch, background: `hsl(${hue}, ${sat}%, ${light}%)` }
        } else {
          swatch = { ...swatch, background: 'rgba(255,255,255,0.06)' }
        }
        return (
          <div style={{display:'flex', alignItems:'center'}}>
            <div>Hottest:</div>
            <div style={{marginLeft:8, fontWeight:700, maxWidth:160, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{title}</div>
            <div style={swatch} />
          </div>
        )
      })()}
      <div style={{marginTop:6,fontSize:12}}>
        <div style={{opacity:0.9}}>Last:</div>
        {last ? (
          <div style={{wordBreak:'break-word'}}>
            <div><b>{last.title}</b></div>
            <div>bot: {last.bot ? 'yes' : 'no'}  delta: {last.delta ?? 'n/a'}</div>
            <div style={{opacity:0.7}}>{new Date(last.timestamp).toLocaleTimeString()}</div>
          </div>
        ) : <div style={{opacity:0.6}}>no events yet</div>}
      </div>
      <div style={{marginTop:8}}>
        <div style={{opacity:0.9, fontSize:12}}>Recent</div>
        <div style={{marginTop:6, maxHeight: 160, overflow: 'auto'}}>
          {(() => {
            const sim = simRef.current
            const items = sim ? sim.eventQueue.slice(-10).reverse() : []
            const trunc = (s: string, n = 26) => s.length > n ? s.slice(0, n-1) + '…' : s
            return items.length ? items.map((it, idx) => (
              <div key={idx} style={{fontSize:12, opacity:0.92, display:'flex', alignItems:'center', gap:8, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis'}}>
                <div style={{width:8, height:8, borderRadius:8, background: (it.bot ? 'rgba(255,255,255,0.14)' : 'rgba(120,200,255,0.18)'), flex:'0 0 auto'}} />
                <div style={{flex:'1 1 auto', overflow:'hidden', textOverflow:'ellipsis'}} title={it.title}>{trunc(it.title)}</div>
              </div>
            )) : <div style={{opacity:0.6, fontSize:12}}>no recent topics</div>
          })()}
        </div>
        <div style={{marginTop:8, fontSize:12, opacity:0.75}}>Dev: press <b>S</b> to spawn a test shockwave</div>
      </div>

      
    </div>
  )
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  right: 12,
  top: 12,
  background: 'rgba(10,14,24,0.85)',
  color: '#cfeaff',
  padding: '10px 12px',
  borderRadius: 8,
  fontSize: 13,
  width: 300,
  boxSizing: 'border-box',
  zIndex: 9999,
  boxShadow: '0 6px 18px rgba(0,0,0,0.6)'
}
