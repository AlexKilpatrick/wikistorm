import React, { useState } from 'react'

export default function Legend() {
  const [open, setOpen] = useState(false)
  return (
    <div style={{color:'#cfeaff', position:'relative', padding:'6px 12px'}}>
      <div
        onClick={() => setOpen(v => !v)}
        style={{cursor:'pointer', fontSize:13, color:'rgba(207,234,255,0.92)', opacity:0.9, display:'inline-flex', alignItems:'center', gap:8}}
        aria-expanded={open}
      >
        <div style={{transform: open ? 'rotate(90deg)' : 'rotate(0deg)', transition:'transform 0.12s'}}>▸</div>
        <div style={{fontWeight:700}}>Wiki Lightning Storm — Legend</div>
      </div>

      <div style={{marginTop:8, maxHeight: open ? 260 : 0, overflow:'hidden', transition:'max-height 0.22s ease', opacity: open ? 1 : 0}}>
        <div style={{fontSize:12, lineHeight:1.4, color:'#dfefff', opacity:0.95, background:'rgba(255,255,255,0.02)', padding:10, borderRadius:6}}>
          <div style={{fontWeight:700, marginBottom:6}}>Rings / Halos</div>
          <div style={{marginBottom:8}}>Active Wikipedia pages (size = recent activity, rotation = edit rate)</div>

          <div style={{fontWeight:700, marginBottom:6}}>Particle Trails</div>
          <div style={{marginBottom:8}}>Individual edits flowing through the system</div>

          <div style={{fontWeight:700, marginBottom:6}}>Lightning Bolts</div>
          <div style={{marginBottom:8}}>An edit happening right now (brightness = size of change)</div>

          <div style={{fontWeight:700, marginBottom:6}}>Shockwaves</div>
          <div style={{marginBottom:8}}>Bursts of rapid edits on a page</div>

          <div style={{fontWeight:700, marginBottom:6}}>Color (Hue)</div>
          <div style={{marginBottom:8}}>Stable per page (same color = same article)</div>

          <div style={{fontWeight:700, marginBottom:6}}>Brightness</div>
          <div style={{marginBottom:8}}>Edit impact / energy</div>

          <div style={{fontWeight:700, marginBottom:6}}>Saturation</div>
          <div style={{marginBottom:8}}>Human edits &gt; Bot edits (higher saturation)</div>

          <div style={{fontWeight:700, marginBottom:6}}>Background Motion</div>
          <div>Overall Wikipedia activity level</div>
        </div>
      </div>
    </div>
  )
}
