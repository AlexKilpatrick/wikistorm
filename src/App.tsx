import React from 'react'
import StormCanvas from './components/StormCanvas'
import Legend from './components/Legend'

export default function App() {
  return (
    <div className="app-shell">
      <div className="header">Wiki Lightning Storm</div>
      <Legend />
      <div className="canvas-wrap">
        <StormCanvas />
      </div>
    </div>
  )
}
