import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, ClipboardList, RefreshCw } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { apiClient } from '@/lib/apiClient'

const ACTION_OPTIONS = [
  { value: '', label: 'All Audit Actions' },
  { value: 'alert.resolve', label: 'Alert Resolved' },
  { value: 'transaction.auto_block', label: 'Auto-Block Triggered' },
  { value: 'transactions.batch_score', label: 'Batch CSV Scored' },
  { value: 'model.policy_update', label: 'Cost Policy Updated' },
  { value: 'auth.register', label: 'Organization Registered' },
  { value: 'member.create', label: 'Member Invited' },
]

export default function AuditLogsPage() {
  const [actionFilter, setActionFilter] = useState('')
  const [skip, setSkip] = useState(0)
  const [data, setData] = useState({ items: [], total: 0, limit: 30 })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchLogs = useCallback(async (nextSkip = 0, nextAction = '') => {
    setLoading(true)
    setError(null)
    try {
      const params = { skip: nextSkip, limit: 30 }
      if (nextAction) params.action = nextAction
      const res = await apiClient.get('/audit-logs', { params })
      setData(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load audit logs.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const params = { skip, limit: 30 }
    if (actionFilter) params.action = actionFilter
    apiClient
      .get('/audit-logs', { params })
      .then((res) => {
        if (!active) return
        setData(res.data)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(err.response?.data?.detail || 'Failed to load audit logs.')
      })
    return () => {
      active = false
    }
  }, [skip, actionFilter])

  const items = data.items || []
  const total = data.total || 0
  const limit = data.limit || 30

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            Immutable Governance Trail
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">Audit Logs</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Tamper-evident record of investigator verdicts, auto-blocks, batch imports, and policy
            changes.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => fetchLogs(skip, actionFilter)}
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <Card className="p-4">
        <div className="max-w-xs">
          <Select
            value={actionFilter}
            onValueChange={(v) => {
              setSkip(0)
              setActionFilter(v)
            }}
            options={ACTION_OPTIONS}
            ariaLabel="Filter by audit action"
          />
        </div>
      </Card>

      {error ? (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      {!loading && items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No audit events found"
          description="Events appear automatically when alerts are resolved, batches complete, or policies change."
        />
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-elevated/80 font-mono text-xs uppercase tracking-wider text-ink-muted">
                  <th className="py-3 pr-3 pl-4">Timestamp</th>
                  <th className="px-3 py-3">Action</th>
                  <th className="px-3 py-3">Resource</th>
                  <th className="px-3 py-3">Actor</th>
                  <th className="py-3 pr-4 pl-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {items.map((log) => (
                  <tr key={log.id} className="hover:bg-elevated/60">
                    <td className="py-3 pr-3 pl-4 font-mono text-xs text-ink-muted">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant="blue">{log.action}</Badge>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-ink">
                      {log.resource_type}:{log.resource_id}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-ink-muted">{log.actor_id}</td>
                    <td className="py-3 pr-4 pl-3 font-mono text-xs text-ink-muted">
                      {JSON.stringify(log.metadata || {})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-muted">
            <span className="font-mono text-xs">
              TOTAL EVENTS: <span className="font-semibold text-ink">{total}</span>
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={skip <= 0 || loading}
                onClick={() => setSkip(Math.max(0, skip - limit))}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={skip + items.length >= total || loading}
                onClick={() => setSkip(skip + limit)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
