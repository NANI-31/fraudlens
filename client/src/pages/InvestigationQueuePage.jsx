import { useCallback, useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { ChevronLeft, ChevronRight, RefreshCw, ShieldCheck } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { AlertStatusBadge, DecisionBadge } from '@/components/common/StatusBadge'
import { CaseDossierPanel } from '@/components/queue/CaseDossierPanel'
import { FeedbackStatsBar } from '@/components/queue/FeedbackStatsBar'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import {
  ALERT_STATUS_OPTIONS,
  DECISION_OPTIONS,
  RISK_TIER_OPTIONS,
  formatCurrency,
  formatPercent,
} from '@/config/constants'
import { cn } from '@/lib/cn'
import {
  fetchAlertDetail,
  fetchFeedbackSummary,
  fetchQueue,
} from '@/store/slices/queueSlice'

export default function InvestigationQueuePage() {
  const [statusFilter, setStatusFilter] = useState('')
  const [decisionFilter, setDecisionFilter] = useState('')
  const [tierFilter, setTierFilter] = useState('')
  const [skip, setSkip] = useState(0)

  const dispatch = useDispatch()
  const { items, total, limit, loading, error, selectedDetail, feedbackSummary } = useSelector(
    (state) => state.queue,
  )

  const selectedId = selectedDetail?.alert?.id

  const loadQueueAndStats = useCallback(
    (nextSkip = skip) => {
      dispatch(
        fetchQueue({
          status: statusFilter,
          decision: decisionFilter,
          risk_tier: tierFilter,
          skip: nextSkip,
          limit: 20,
        }),
      ).then((action) => {
        if (fetchQueue.fulfilled.match(action)) {
          const list = action.payload?.items || []
          if (list.length > 0 && !list.some((item) => item.id === selectedId)) {
            dispatch(fetchAlertDetail(list[0].id))
          }
        }
      })
      dispatch(fetchFeedbackSummary())
    },
    [dispatch, statusFilter, decisionFilter, tierFilter, skip, selectedId],
  )

  useEffect(() => {
    loadQueueAndStats(skip)
  }, [loadQueueAndStats, skip])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            SOC Split-Screen Workbench
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">Investigation Queue</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Prioritized Review &amp; Block alerts paired with live case dossier and feedback
            resolution.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => loadQueueAndStats(skip)}
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Sync Queue
        </Button>
      </div>

      <FeedbackStatsBar feedback={feedbackSummary} />

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setSkip(0)
              setStatusFilter(v)
            }}
            options={ALERT_STATUS_OPTIONS}
            ariaLabel="Filter by alert status"
          />
          <Select
            value={decisionFilter}
            onValueChange={(v) => {
              setSkip(0)
              setDecisionFilter(v)
            }}
            options={DECISION_OPTIONS}
            ariaLabel="Filter by policy decision"
          />
          <Select
            value={tierFilter}
            onValueChange={(v) => {
              setSkip(0)
              setTierFilter(v)
            }}
            options={RISK_TIER_OPTIONS}
            ariaLabel="Filter by risk tier"
          />
        </div>
      </Card>

      {error ? (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Master-Detail Split Triage Layout */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          {!loading && items.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="Queue clear"
              description="No alerts match the selected filters."
            />
          ) : (
            <div className="custom-scrollbar max-h-[680px] space-y-2 overflow-y-auto pr-1">
              {items.map((alert) => {
                const isSelected = alert.id === selectedId
                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => dispatch(fetchAlertDetail(alert.id))}
                    className={cn(
                      'w-full cursor-pointer rounded-lg border p-3.5 text-left transition',
                      isSelected
                        ? 'border-violet-500 bg-gradient-to-r from-violet-950/60 via-elevated to-blue-950/40 shadow-sm'
                        : 'border-line bg-gradient-to-br from-surface to-canvas/90 hover:border-blue-500/50 hover:from-elevated/80 hover:to-surface',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-violet-300">
                        {alert.transaction_id}
                      </span>
                      <AlertStatusBadge status={alert.status} />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="font-mono text-base font-bold text-ink">
                        {formatCurrency(alert.amount)}
                      </span>
                      <DecisionBadge decision={alert.decision} />
                    </div>
                    <div className="mt-2 flex items-center justify-between font-mono text-xs text-ink-muted">
                      <span>Prob: {formatPercent(alert.fraud_probability)}</span>
                      <span>Priority: {Number(alert.priority_score).toFixed(2)}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {total > limit ? (
            <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
              <span className="font-mono">
                {skip + 1}–{Math.min(skip + items.length, total)} of {total}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={skip <= 0 || loading}
                  onClick={() => setSkip(Math.max(0, skip - limit))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={skip + items.length >= total || loading}
                  onClick={() => setSkip(skip + limit)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="lg:col-span-7">
          <CaseDossierPanel
            key={selectedId || 'empty-dossier'}
            onResolved={() => loadQueueAndStats(skip)}
          />
        </div>
      </div>
    </div>
  )
}
