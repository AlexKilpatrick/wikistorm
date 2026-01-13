export type PageTitle = string

export interface StormCell {
  title: PageTitle
  x: number
  y: number
  charge: number
  radius: number
  angularVelocity: number
  decay: number
  hue?: number
  sat?: number
}

export interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  polarity: number
}

export interface Bolt {
  x1: number
  y1: number
  x2: number
  y2: number
  life: number
  branches?: Bolt[]
}

export interface Pulse {
  x: number // normalized 0..1
  y: number // normalized 0..1
  age: number
  life: number
  radiusStart: number
  radiusEnd: number
}

export interface SparkParticle {
  x: number
  y: number
  px: number
  py: number
  vx: number
  vy: number
  life: number
  maxLife: number
  polarity: number
  energy: number
  hue?: number
  sat?: number
}

export interface Bolt {
  points: { x: number; y: number }[]
  life: number
  maxLife: number
  thickness: number
  intensity: number
  afterglowLife: number
  hue?: number
  sat?: number
}

export interface Shockwave {
  x: number
  y: number
  radius: number
  speed: number
  life: number
  maxLife: number
  strength: number
}

export class SimState {
  cells: Map<PageTitle, StormCell>
  sparks: Spark[]
  bolts: Bolt[]
  // simple stats and queues
  eventsProcessed: number
  lastTitle?: PageTitle
  eventQueue: Array<{ timestamp: number; title: string; bot?: boolean; delta?: number }>
  recentTimestamps: number[]
  pulses: Pulse[]
  // sparks and cells
  sparks: SparkParticle[]
  cellsMap: Map<PageTitle, StormCell>
  bolts: Bolt[]
  shockwaves: Shockwave[]
  // debug counters
  _debugBoltsCreated: number
  _debugShockCreated: number
  // idle/activity helpers
  _lastBoltMs?: number
  _fakeBoltsCreated: number
  _fakeCellsCreated: number
  // derived stats
  eventsPerSec5: number

  constructor() {
    this.cells = new Map()
    this.sparks = []
    this.bolts = []
    this.eventsProcessed = 0
    this.eventQueue = []
    this.recentTimestamps = []
    this.pulses = []
    this.eventsPerSec5 = 0
    this.sparks = []
    this.cellsMap = new Map()
    this.bolts = []
    this.shockwaves = []
    this._debugBoltsCreated = 0
    this._debugShockCreated = 0
    this._lastBoltMs = Date.now()
    this._fakeBoltsCreated = 0
    this._fakeCellsCreated = 0
  }

  // advance simulation by dt seconds
  step(dt: number) {
    // advance pulses
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i]
      p.age += dt
      if (p.age >= p.life) this.pulses.splice(i, 1)
    }

    // prune old timestamps older than 10s
    const now = Date.now()
    const cutoff10 = now - 10_000
    while (this.recentTimestamps.length && this.recentTimestamps[0] < cutoff10) {
      this.recentTimestamps.shift()
    }

    // compute 5s rate
    const cutoff5 = now - 5_000
    const count5 = this.recentTimestamps.filter(t => t >= cutoff5).length
    this.eventsPerSec5 = count5 / 5
    // advance sparks
    const maxSparkVel = 2.5
    const maxAccel = 10
    const eps = 1e-4
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]
      // save prev pos
      s.px = s.x
      s.py = s.y

      // accumulate forces from nearby cells
      let ax = 0
      let ay = 0
      for (const cell of this.cellsMap.values()) {
        const dx = cell.x - s.x
        const dy = cell.y - s.y
        const dist2 = dx*dx + dy*dy + eps
        const dist = Math.sqrt(dist2)
        // normalized direction
        const nx = dx / dist
        const ny = dy / dist
        // attraction magnitude ~ cell.charge / dist^2
        const forceMag = (cell.charge) / dist2
        // polarity: positive sparks attract, negative repel
        const sign = s.polarity >= 0 ? 1 : -1
        ax += nx * forceMag * sign
        ay += ny * forceMag * sign
        // tangential (orbit) component
        const tx = -ny
        const ty = nx
        const tangential = 0.5 * cell.charge / (dist + 0.1)
        ax += tx * tangential * 0.3
        ay += ty * tangential * 0.3
      }
      // cap accel
      const aMag = Math.sqrt(ax*ax + ay*ay)
      if (aMag > maxAccel) { ax = ax / aMag * maxAccel; ay = ay / aMag * maxAccel }

      s.vx += ax * dt
      s.vy += ay * dt
      // cap vel
      const vmag = Math.sqrt(s.vx*s.vx + s.vy*s.vy)
      if (vmag > maxSparkVel) { s.vx = s.vx / vmag * maxSparkVel; s.vy = s.vy / vmag * maxSparkVel }

      s.x += s.vx * dt
      s.y += s.vy * dt

      s.life -= dt
      if (s.life <= 0) this.sparks.splice(i, 1)
    }

    // decay cells (smaller tau => faster fade)
    const tau = 9 // seconds half-life-like (was 20)
    for (const [key, cell] of Array.from(this.cellsMap.entries())) {
      // exponential decay
      cell.charge *= Math.exp(-dt / tau)
      cell.radius = 0.02 + 0.03 * Math.sqrt(cell.charge + 1)
      cell.angularVelocity = 0.1 * Math.sqrt(cell.charge + 1)
      // remove very low-charge cells sooner so the field clears to black
      if (cell.charge < 0.06) this.cellsMap.delete(key)
    }

    // enforce caps
    const maxSparks = 10000
    if (this.sparks.length > maxSparks) this.sparks.splice(0, this.sparks.length - maxSparks)
    const maxCells = 200
    if (this.cellsMap.size > maxCells) {
      // remove lowest charge cells
      const arr = Array.from(this.cellsMap.values()).sort((a,b)=>a.charge-b.charge)
      const toRemove = this.cellsMap.size - maxCells
      for (let i=0;i<toRemove;i++) this.cellsMap.delete(arr[i].title)
    }
    // advance bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]
      b.life -= dt
      if (b.life <= 0) this.bolts.splice(i, 1)
    }

    // advance shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i]
      s.life -= dt
      s.radius += s.speed * dt
      if (s.life <= 0) this.shockwaves.splice(i, 1)
    }

    // bolt/shock caps
    const maxBolts = 200
    if (this.bolts.length > maxBolts) this.bolts.splice(0, this.bolts.length - maxBolts)
    const maxShock = 50
    if (this.shockwaves.length > maxShock) this.shockwaves.splice(0, this.shockwaves.length - maxShock)

    // IDLE ACTIVITY: if it's been quiet, seed some fake bolts or cells to keep the field lively
    try {
      const now = Date.now()
      const boltIdleMs = 3000
      // if no bolt created recently, occasionally spawn a fake bolt
      if ((this._lastBoltMs || 0) + boltIdleMs < now) {
        // spawn near hottest cell if any
        const hottest = Array.from(this.cellsMap.values()).sort((a,b)=>b.charge-a.charge)[0]
        const cx = hottest ? hottest.x : (0.3 + Math.random()*0.4)
        const cy = hottest ? hottest.y : (0.3 + Math.random()*0.4)
        if (Math.random() < 0.6) {
          const fb = this.makeBolt({ x: cx, y: cy }, 1.6, false, hottest?.hue, hottest?.sat)
          if (fb) {
            this.bolts.push(fb)
            this._fakeBoltsCreated = (this._fakeBoltsCreated || 0) + 1
          }
        }
        this._lastBoltMs = now
      }

      // if too few cells, seed a couple of faint fake cells
      const minCells = 5
      if (this.cellsMap.size < minCells) {
        const toMake = Math.min(3, minCells - this.cellsMap.size)
        for (let i=0;i<toMake;i++) {
          const title = `__seed_${Date.now()}_${Math.floor(Math.random()*10000)}`
          const nx = Math.random()
          const ny = Math.random()
          const cell: any = { title, x: nx, y: ny, charge: 0.6 + Math.random()*0.9, radius: 0.02, angularVelocity: 0.05, decay: 12 }
          cell.hue = Math.floor(Math.random()*360)
          cell.sat = 48 + Math.floor(Math.random()*24)
          this.cellsMap.set(title, cell)
          this._fakeCellsCreated = (this._fakeCellsCreated || 0) + 1
          // spawn a few tiny sparks for motion
          for (let s=0;s<3;s++) {
            this.sparks.push({ x: nx, y: ny, px: nx, py: ny, vx: (Math.random()-0.5)*0.6, vy: (Math.random()-0.5)*0.6, life: 0.6+Math.random()*0.6, maxLife: 0.6+Math.random()*0.6, polarity: 1, energy: 0.3, hue: cell.hue, sat: cell.sat })
          }
        }
      }
    } catch (_) {}
  }

  // apply an edit event into the sim state
  applyEvent(event: { timestamp: number; title: string; serverName?: string; bot?: boolean; user?: string; delta?: number }) {
    this.eventsProcessed += 1
    if (event && event.title) this.lastTitle = String(event.title)
    try { console.debug && console.debug('Sim.applyEvent', { title: event.title, delta: event.delta, bot: event.bot }) } catch (_) {}

    // append to bounded queue (max 2000)
    this.eventQueue.push({ timestamp: event.timestamp, title: event.title, bot: event.bot, delta: event.delta })
    if (this.eventQueue.length > 2000) this.eventQueue.shift()

    // record timestamp for rate calculation
    this.recentTimestamps.push(event.timestamp || Date.now())
    if (this.recentTimestamps.length > 5000) this.recentTimestamps.shift()

    // spawn a simple pulse at deterministic position based on title
    const [nx, ny] = this.titleToXY(event.title)
    const life = 300 + Math.random() * 500 // ms; we'll store seconds in pulse life
    this.pulses.push({ x: nx, y: ny, age: 0, life: life / 1000, radiusStart: 6, radiusEnd: 48 + Math.random() * 40 })

    // update or create storm cell
    const energy = Math.max(1, Math.abs(event.delta ?? 1))
    const addCharge = Math.log2(1 + energy) * 0.6
    const title = event.title
    let cell = this.cellsMap.get(title)
    if (!cell) {
      cell = {
        title,
        x: nx,
        y: ny,
        charge: 0,
        radius: 0.02,
        angularVelocity: 0,
        decay: 20,
        lastEditMs: event.timestamp || Date.now()
      } as any
      // assign stable hue/saturation based on title
      const hue = this.titleToHue(title)
      const sat = event.bot ? 28 : 64
      cell.hue = hue
      cell.sat = sat
      this.cellsMap.set(title, cell)
      try { console.debug && console.debug('Sim: cell created', { title, hue, sat }) } catch(_) {}
    }
    cell.charge = (cell.charge || 0) + addCharge
    cell.lastEditMs = event.timestamp || Date.now()
    cell.radius = 0.02 + 0.03 * Math.sqrt(cell.charge + 1)
    cell.angularVelocity = 0.1 * Math.sqrt(cell.charge + 1)

    // spawn sparks around the cell
    const sparkCount = Math.min(12, Math.max(1, Math.floor(Math.sqrt(addCharge) * 3)))
    for (let i=0;i<sparkCount;i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 0.4 + Math.random() * 1.2
      const vx = Math.cos(angle) * speed
      const vy = Math.sin(angle) * speed
      const polarity = (event.delta && event.delta < 0) ? -1 : 1
      const sp: SparkParticle = {
        x: nx,
        y: ny,
        px: nx,
        py: ny,
        vx,
        vy,
        life: 0.5 + Math.random() * 2,
        maxLife: 0.5 + Math.random() * 2,
        polarity,
        energy: addCharge
        , hue: cell.hue, sat: cell.sat
      }
      this.sparks.push(sp)
    }

    // spawn one bolt for this edit
    const boltIntensity = Math.min(4, Math.log2(1 + Math.abs(event.delta || 0)) + 1)
    const bolt = this.makeBolt({ x: nx, y: ny }, boltIntensity, event.bot, cell.hue, cell.sat)
    if (bolt) {
      this.bolts.push(bolt)
      this._debugBoltsCreated += 1
      this._lastBoltMs = Date.now()
      // small debug log to help visibility in console when running locally
      try { console.debug && console.debug('Sim: bolt created', { title, intensity: boltIntensity, bot: !!event.bot, boltsNow: this.bolts.length }) } catch (_) {}
    }

    // burst detection: count edits for this title in last 3s
    const now = event.timestamp || Date.now()
    if (!((this as any)._perTitle)) (this as any)._perTitle = new Map<string, number[]>()
    const per = (this as any)._perTitle as Map<string, number[]>
    let arr = per.get(title)
    if (!arr) { arr = []; per.set(title, arr) }
    arr.push(now)
    // prune >5s
    while (arr.length && arr[0] < now - 5000) arr.shift()
    const recentCount = arr.filter(t=>t >= now - 3000).length
    if (recentCount >= 4) {
      // trigger shockwave and a quick strobe of bolts
      this.shockwaves.push({ x: nx, y: ny, radius: 0.01 * Math.min(1, Math.sqrt(this.cellsMap.get(title)?.charge||1)), speed: 0.6 * (1 + boltIntensity/2), life: 1.4, maxLife: 1.4, strength: boltIntensity })
      this._debugShockCreated += 1
      // strobe bolts (3-6) over short time: spawn immediately a few bolts
      const strobe = 3 + Math.floor(Math.random()*4)
      for (let s = 0; s < strobe; s++) {
        const b2 = this.makeBolt({ x: nx, y: ny }, boltIntensity * 0.8, event.bot)
        if (b2) this.bolts.push(b2)
      }
      // clear arr so we don't retrigger immediately
      per.set(title, [])
    }
  }

  makeBolt(center: { x: number; y: number }, intensity: number, isBot?: boolean, hueArg?: number, satArg?: number): Bolt | null {
    // choose endpoint either random near center or near another cell
    const useOther = (Math.random() < 0.25) && this.cellsMap.size > 1
    let end = { x: center.x + (Math.random()-0.5)*0.05, y: center.y + (Math.random()-0.5)*0.05 }
    if (useOther) {
      const cells = Array.from(this.cellsMap.values())
      const other = cells[Math.floor(Math.random()*cells.length)]
      end = { x: other.x, y: other.y }
    }

    // midpoint displacement to build polyline
    function subdiv(a: {x:number;y:number}, b:{x:number;y:number}, depth:number, disp:number, out: {x:number;y:number}[]) {
      if (depth <= 0) { out.push(b); return }
      const mx = (a.x + b.x)/2
      const my = (a.y + b.y)/2
      // perpendicular jitter
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len = Math.sqrt(dx*dx + dy*dy) + 1e-6
      const nx = -dy / len
      const ny = dx / len
      const jitter = (Math.random()*2 - 1) * disp
      const mid = { x: mx + nx * jitter, y: my + ny * jitter }
      subdiv(a, mid, depth-1, disp*0.5, out)
      subdiv(mid, b, depth-1, disp*0.5, out)
    }

    const points: {x:number;y:number}[] = []
    points.push({ x: center.x, y: center.y })
    const baseDisp = 0.035 * (0.5 + Math.random())
    subdiv(points[0], end, 3, baseDisp, points)

    // give bolts slightly longer life so they are visible even under variable frame dt
    const boltLife = 0.16 + Math.random()*0.42
    const afterglow = 0.8 + Math.random()*1.0
    const thickness = isBot ? 0.8 : 1.5 + intensity*0.8
    const intensityVal = Math.min(1, intensity/4)

    const bolt: Bolt = { points, life: boltLife, maxLife: boltLife, thickness, intensity: intensityVal, afterglowLife: afterglow, hue: hueArg, sat: satArg }

    // branches: 0-2
    const branches = Math.floor(Math.random()*3)
    for (let i=0;i<branches;i++) {
      const segIndex = 1 + Math.floor(Math.random()*(points.length-2))
      const a = points[segIndex]
      const b = points[segIndex+1]
      const branchEnd = { x: (a.x+b.x)/2 + (Math.random()-0.5)*0.05, y: (a.y+b.y)/2 + (Math.random()-0.5)*0.05 }
      const bpoints: {x:number;y:number}[] = []
      bpoints.push(points[segIndex])
      subdiv(bpoints[0], branchEnd, 2, baseDisp*0.6, bpoints)
      // append branch as separate bolt (shorter life)
      const brLife = boltLife * (0.5 + Math.random()*0.8)
      this.bolts.push({ points: bpoints, life: brLife, maxLife: brLife, thickness: thickness*0.7, intensity: intensityVal*0.8, afterglowLife: afterglow*0.6, hue: hueArg, sat: satArg })
    }

    // mark this as the most recent bolt time so idle seeding won't immediately trigger
    try { this._lastBoltMs = Date.now() } catch (_) {}
    return bolt
  }

  // map title -> normalized x,y in [0,1]
  titleToXY(title: string): [number, number] {
    // djb2 hash
    let h = 5381
    for (let i = 0; i < title.length; i++) {
      h = ((h << 5) + h) ^ title.charCodeAt(i)
    }
    const x = (Math.abs(h) % 1000) / 1000
    const y = (Math.abs((h * 2654435761) | 0) % 1000) / 1000
    return [x, y]
  }

  // stable hue (0-360) derived from title
  titleToHue(title: string): number {
    let h = 5381
    for (let i = 0; i < title.length; i++) {
      h = ((h << 5) + h) ^ title.charCodeAt(i)
    }
    // map to 0..359
    const hue = Math.abs(h) % 360
    return hue
  }

  // developer helper: spawn a shockwave at normalized coords
  spawnShock(x: number, y: number, strength = 1) {
    const radius = 0.01 * Math.min(1, Math.sqrt(1))
    const life = 1.4
    const speed = 0.6 * (1 + strength / 2)
    this.shockwaves.push({ x, y, radius, speed, life, maxLife: life, strength })
    this._debugShockCreated = (this._debugShockCreated || 0) + 1
    try { console.debug && console.debug('Sim: spawnShock', { x, y, strength, shockCount: this.shockwaves.length }) } catch(_) {}
  }
}
