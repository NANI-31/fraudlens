import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { AlertTriangle, Info, Radar, RefreshCw } from 'lucide-react'
import { ClusterScatterPanel } from '@/components/analytics/ClusterScatterPanel'
import { EmptyState } from '@/components/common/EmptyState'
import { DecisionBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { formatCurrency, formatPercent } from '@/config/constants'
import { fetchClustersAnalytics } from '@/store/slices/analyticsSlice'

export default function SegmentsAnomaliesPage() {
  const dispatch = useDispatch()
  const { clustersData, clustersLoading, error } = useSelector((state) => state.analytics)

  useEffect(() => {
    dispatch(fetchClustersAnalytics())
  }, [dispatch])

  const clusters = clustersData?.clusters || []
  const anomalies = clustersData?.top_anomalies || []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            Unsupervised Telemetry
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            Segments &amp; Anomalies
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            K-Means behavioral clustering paired with Isolation Forest structural outlier detection.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => dispatch(fetchClustersAnalytics())}
          disabled={clustersLoading}
        >
          <RefreshCw className={`h-4 w-4 ${clustersLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {clustersData?.note ? (
        <div className="flex items-start gap-2.5 rounded-md border border-violet-500/35 bg-violet-500/12 px-4 py-3 text-sm text-violet-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <span>{clustersData.note}</span>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      <ClusterScatterPanel clusters={clusters} />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Top Isolation Forest Structural Outliers</CardTitle>
            <CardDescription>
              Transactions scoring &ge; 65% on the unsupervised anomaly detector.
            </CardDescription>
          </div>
          <Badge variant="amber">
            <Radar className="h-3 w-3" />
            {anomalies.length} outliers
          </Badge>
        </CardHeader>

        {anomalies.length === 0 ? (
          <EmptyState
            icon={Radar}
            title="No high-anomaly outliers detected"
            description="Transactions scoring >= 65% on Isolation Forest will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line font-mono text-xs uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 pr-3">Transaction</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5">Segment</th>
                  <th className="px-3 py-2.5 text-right">Anomaly</th>
                  <th className="px-3 py-2.5 text-right">Prob</th>
                  <th className="px-3 py-2.5">Decision</th>
                  <th className="py-2.5 pl-3">Signals</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {anomalies.map((row) => (
                  <tr key={row.transaction_id} className="hover:bg-elevated/60">
                    <td className="py-3 pr-3">
                      <span className="block font-mono text-sm font-semibold text-violet-300">
                        {row.transaction_id}
                      </span>
                      <span className="font-mono text-xs text-ink-muted">
                        {row.account_id} · {row.country}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-muted">{row.cluster_label}</td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-amber-300">
                      {formatPercent(row.anomaly_score, 0)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink">
                      {formatPercent(row.fraud_probability)}
                    </td>
                    <td className="px-3 py-3">
                      <DecisionBadge decision={row.decision} />
                    </td>
                    <td className="py-3 pl-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(row.anomaly_reasons || []).map((reason) => (
                          <span
                            key={reason}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-200"
                          >
                            <AlertTriangle className="h-3 w-3 shrink-0 text-amber-400" />
                            {reason}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
