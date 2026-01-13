// Simple ingest for Wikimedia recentchange via SSE

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'

export interface EditEvent {
  timestamp: number // ms
  title: string
  serverName: string
  bot?: boolean
  user?: string
  delta?: number
  type?: string
}

export interface RecentChangeStreamOptions {
  url?: string
  serverName?: string
  includeBots?: boolean
  excludeCategories?: boolean
  /**
   * Additional title prefixes to exclude (case-insensitive). Defaults to ['Category','Draft']
   */
  excludePrefixes?: string[]
  onEvent: (ev: EditEvent) => void
  onStatus?: (s: ConnectionStatus) => void
}

export function startRecentChangeStream(opts: RecentChangeStreamOptions) {
  const url = opts.url || 'https://stream.wikimedia.org/v2/stream/recentchange'
  const serverName = opts.serverName ?? 'en.wikipedia.org'
  const includeBots = opts.includeBots ?? false
  const excludeCategories = opts.excludeCategories ?? true
  const excludePrefixes = opts.excludePrefixes ?? ['Category', 'Draft', 'List', 'User', 'Wikipedia']
  const onEvent = opts.onEvent
  const onStatus = opts.onStatus || (() => {})

  let es: EventSource | null = null
  let closed = false
  let reconnectDelay = 1000
  const maxDelay = 10000
  let reconnectTimer: number | null = null

  function setStatus(s: ConnectionStatus) {
    try { onStatus(s) } catch (_) {}
  }

  function handleMessage(e: MessageEvent) {
    if (!e.data) return
    let parsed: any = null
    try { parsed = JSON.parse(e.data) } catch (err) { return }
    if (!parsed) return
    if (parsed.server_name !== serverName) return
    if (!includeBots && parsed.bot) return
    const titleStr = String(parsed.title || parsed.page_title || '')
    // exclude Category namespace if requested
    if (excludeCategories && (titleStr.startsWith('Category:') || titleStr === 'Category')) return
    // exclude any additional prefixes (case-insensitive), allow either 'Prefix' or 'Prefix:'
    const low = titleStr.toLowerCase()
    for (const p of excludePrefixes) {
      const pl = String(p).toLowerCase()
      if (pl.length === 0) continue
      if (low === pl || low.startsWith(pl + ':') || low.startsWith(pl)) {
        return
      }
    }

    const ev: EditEvent = {
      timestamp: (parsed.timestamp ? parsed.timestamp * 1000 : Date.now()),
      title: titleStr,
      serverName: String(parsed.server_name || ''),
      bot: !!parsed.bot,
      user: parsed.user,
      delta: parsed.length && parsed.old_length ? parsed.length - parsed.old_length : (parsed.delta || undefined),
      type: parsed.type || parsed.wiki || parsed.kind || undefined,
    }

    try { onEvent(ev) } catch (err) { console.error('onEvent error', err) }
  }

  function connect() {
    if (closed) return
    setStatus(reconnectDelay === 1000 ? 'connecting' : 'reconnecting')
    try {
      es = new EventSource(url)
      es.onmessage = handleMessage
      es.onopen = () => {
        reconnectDelay = 1000
        setStatus('connected')
      }
      es.onerror = () => {
        setStatus('disconnected')
        try { es?.close() } catch (_) {}
        es = null
        if (closed) return
        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = null
          reconnectDelay = Math.min(maxDelay, reconnectDelay * 2)
          connect()
        }, reconnectDelay)
      }
    } catch (err) {
      setStatus('disconnected')
      if (closed) return
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null
        reconnectDelay = Math.min(maxDelay, reconnectDelay * 2)
        connect()
      }, reconnectDelay)
    }
  }

  return {
    start() { closed = false; connect() },
    stop() {
      closed = true
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
      if (es) { try { es.close() } catch (_) {} ; es = null }
      setStatus('disconnected')
    }
  }
}

export default startRecentChangeStream
