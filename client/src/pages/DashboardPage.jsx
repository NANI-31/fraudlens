import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router'
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Gauge,
  RefreshCw,
  ShieldAlert,
  Zap,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { formatCurrency, formatPercent } from '@/config/constants'
import { useAuth } from '@/hooks/useAuth'
import { fetchOverviewAnalytics } from '@/store/slices/analyticsSlice'

export default function DashboardPage() {
  const dispatch = useDispatch()
  const { organization } = useAuth()
  const { overview, overviewLoading, overviewError } = useSelector((state) => state.analytics)

  useEffect(() => {
    dispatch(fetchOverviewAnalytics())
  }, [dispatch])

  const decisions = overview?.decision_counts || { approve: 0, review: 0, block: 0 }
  const totalTx = overview?.total_transactions || 0

  const approvePct = totalTx > 0 ? (decisions.approve / totalTx) * 100 : 0
  const reviewPct = totalTx > 0 ? (decisions.review / totalTx) * 100 : 0
  const blockPct = totalTx > 0 ? (decisions.block / totalTx) * 100 : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            Telemetry Overview // {organization?.name}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">Risk Command Center</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Live transaction policy routing, flagged financial exposure, and investigator precision.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => dispatch(fetchOverviewAnalytics())}
            disabled={overviewLoading}
          >
            <RefreshCw className={`h-4 w-4 ${overviewLoading ? 'animate-spin' : ''}`} />
            Sync
          </Button>
          <Link to="/transactions?tab=scorer">
            <Button size="sm">
              <Zap className="h-4 w-4" />
              Score Transaction
            </Button>
          </Link>
        </div>
      </div>

      {overviewError ? (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {overviewError}
        </div>
      ) : null}

      {/* Bento KPI Grid with Left Signal Accents */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-l-2 border-l-violet-500">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Processed Tx
            </span>
            <ArrowLeftRight className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {totalTx.toLocaleString()}
          </p>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            Vol: <span className="text-ink">{formatCurrency(overview?.total_volume_inr)}</span>
          </p>
        </Card>

        <Card className="border-l-2 border-l-amber-500">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Flagged Exposure
            </span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {formatCurrency(overview?.flagged_exposure_inr)}
          </p>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            REV {decisions.review} · BLK {decisions.block}
          </p>
        </Card>

        <Card className="border-l-2 border-l-rose-500">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Open Alerts
            </span>
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {overview?.open_alerts ?? 0}
          </p>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            Fraud {overview?.confirmed_fraud_count ?? 0} · FP {overview?.false_positive_count ?? 0}
          </p>
        </Card>

        <Card className="border-l-2 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Model Latency
            </span>
            <Gauge className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {overview ? `${Number(overview.avg_latency_ms || 0).toFixed(2)} ms` : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            Precision:{' '}
            <span className="text-emerald-300">
              {overview?.investigator_precision !== null &&
              overview?.investigator_precision !== undefined
                ? formatPercent(overview.investigator_precision)
                : 'Pending verdicts'}
            </span>
          </p>
        </Card>
      </div>

      {/* Stacked Segmented Decision Bar + Category Table */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Decision Policy Distribution</CardTitle>
              <CardDescription>
                Real-time Approve / Review / Block routing mix.
              </CardDescription>
            </div>
            <Badge variant="blue">
              <Activity className="h-3 w-3" />
              REV ≥ {organization?.review_threshold ?? 0.15} · BLK ≥{' '}
              {organization?.block_threshold ?? 0.3}
            </Badge>
          </CardHeader>

          {/* Segmented Horizontal Telemetry Bar */}
          <div className="mb-5 flex h-3 w-full overflow-hidden rounded-sm bg-canvas">
            <div className="bg-gradient-to-r from-emerald-600 to-teal-500" style={{ width: `${approvePct}%` }} />
            <div className="bg-gradient-to-r from-amber-500 to-orange-500" style={{ width: `${reviewPct}%` }} />
            <div className="bg-gradient-to-r from-rose-600 to-pink-600" style={{ width: `${blockPct}%` }} />
          </div>

          <div className="space-y-3">
            {[
              { label: 'Auto-Approve', dot: 'bg-emerald-400', count: decisions.approve, pct: approvePct },
              { label: 'Manual Review', dot: 'bg-amber-400', count: decisions.review, pct: reviewPct },
              { label: 'Auto-Block', dot: 'bg-rose-500', count: decisions.block, pct: blockPct },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm"
              >
                <span className="flex items-center gap-2 font-medium text-ink">
                  <span className={`h-2.5 w-2.5 rounded-full ${row.dot}`} />
                  {row.label}
                </span>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {row.count} tx ({row.pct.toFixed(1)}%)
                </span>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            <Link to="/transactions">
              <Button variant="secondary" size="sm">
                Inspect Ledger
              </Button>
            </Link>
            <Link to="/queue">
              <Button variant="secondary" size="sm">
                Open Triage Split-View
              </Button>
            </Link>
          </div>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Exposure by Merchant Vertical</CardTitle>
              <CardDescription>
                Transaction volume and flagged counts grouped by category.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line font-mono text-xs uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="px-3 py-2.5 text-right">Count</th>
                  <th className="px-3 py-2.5 text-right">Flagged</th>
                  <th className="py-2.5 pl-3 text-right">Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {(overview?.category_breakdown || []).map((cat) => (
                  <tr key={cat.merchant_category} className="hover:bg-elevated/60">
                    <td className="py-2.5 pr-4 font-medium capitalize text-ink">
                      {cat.merchant_category.replaceAll('_', ' ')}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-muted">
                      {cat.tx_count}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <Badge variant={cat.flagged_count > 0 ? 'amber' : 'neutral'}>
                        {cat.flagged_count}
                      </Badge>
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-ink">
                      {formatCurrency(cat.volume_inr)}
                    </td>
                  </tr>
                ))}
                {!overview?.category_breakdown?.length ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-ink-muted">
                      No transactions recorded yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  )
}
