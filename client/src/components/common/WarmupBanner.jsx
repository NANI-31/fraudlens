import { useEffect, useState } from 'react'
import { Loader2, RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { apiClient } from '@/lib/apiClient'

export function WarmupBanner() {
  const [status, setStatus] = useState('checking')

  const checkHealth = async () => {
    setStatus('checking')
    try {
      const res = await apiClient.get('/health', { timeout: 60000 })
      setStatus(res.data?.status === 'ok' ? 'ready' : 'degraded')
    } catch {
      setStatus('offline')
    }
  }

  useEffect(() => {
    let active = true
    apiClient
      .get('/health', { timeout: 60000 })
      .then((res) => {
        if (!active) return
        setStatus(res.data?.status === 'ok' ? 'ready' : 'degraded')
      })
      .catch(() => {
        if (!active) return
        setStatus('offline')
      })
    return () => {
      active = false
    }
  }, [])

  if (status === 'ready') return null

  return (
    <div className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono">
          {status === 'checking' ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
              HANDSHAKE: Waking FraudLens scoring engine &amp; loading ML bundle...
            </>
          ) : status === 'degraded' ? (
            <>
              <WifiOff className="h-3.5 w-3.5 text-amber-400" />
              DEGRADED: Scoring API reachable, database or model bundle unavailable.
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5 text-rose-400" />
              OFFLINE: Unable to reach FastAPI scoring endpoint. Start server on port 8000.
            </>
          )}
        </div>
        {status !== 'checking' ? (
          <Button variant="secondary" size="xs" onClick={checkHealth}>
            <RefreshCw className="h-3 w-3" />
            Retry
          </Button>
        ) : null}
      </div>
    </div>
  )
}
