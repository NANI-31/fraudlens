import { Layers } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { formatCurrency, formatPercent } from '@/config/constants'

const CLUSTER_COLORS = ['#7c3aed', '#3b82f6', '#10b981', '#f59e0b', '#f43f5e']

export function ClusterScatterPanel({ clusters }) {
  if (!clusters || clusters.length === 0) return null

  const maxAmt = Math.max(...clusters.map((c) => Number(c.avg_amount || 0)), 100)
  const maxFraud = Math.max(...clusters.map((c) => Number(c.baseline_fraud_rate || 0)), 0.05)
  const maxTx = Math.max(...clusters.map((c) => Number(c.baseline_tx_count || 1)), 1)

  const width = 620
  const height = 260
  const padL = 56
  const padR = 24
  const padT = 22
  const padB = 38
  const innerW = width - padL - padR
  const innerH = height - padT - padB

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>K-Means Behavioral Cluster Map</CardTitle>
          <CardDescription>
            Avg Transaction Amount vs. Observed Fraud Rate (bubble size = cluster volume)
          </CardDescription>
        </div>
        <Badge variant="neutral">
          <Layers className="h-3 w-3" />
          Exploratory Only
        </Badge>
      </CardHeader>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="overflow-x-auto rounded-md border border-line bg-canvas p-3">
            <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[460px]">
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padT + innerH * (1 - frac)
                return (
                  <g key={frac}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={width - padR}
                      y2={y}
                      stroke="#1e2b45"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-xs"
                    >
                      {(frac * maxFraud * 100).toFixed(1)}%
                    </text>
                  </g>
                )
              })}

              <line x1={padL} y1={padT + innerH} x2={width - padR} y2={padT + innerH} stroke="#2b3c5e" />
              <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#2b3c5e" />

              {clusters.map((c, idx) => {
                const cx = padL + (Number(c.avg_amount) / maxAmt) * innerW * 0.9 + 14
                const cy = padT + innerH - (Number(c.baseline_fraud_rate) / maxFraud) * innerH * 0.9
                const r = 10 + Math.sqrt(Number(c.baseline_tx_count) / maxTx) * 18
                const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length]
                return (
                  <g key={c.cluster_id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={color}
                      fillOpacity={0.22}
                      stroke={color}
                      strokeWidth={2}
                    />
                    <text
                      x={cx}
                      y={cy + 4}
                      textAnchor="middle"
                      className="fill-slate-100 font-mono text-xs font-bold"
                    >
                      C{c.cluster_id}
                    </text>
                  </g>
                )
              })}

              <text
                x={padL + innerW / 2}
                y={height - 8}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-xs"
              >
                Average Transaction Amount (INR)
              </text>
            </svg>
          </div>
        </div>

        <div className="space-y-2.5 lg:col-span-5">
          {clusters.map((c, idx) => (
            <div
              key={c.cluster_id}
              className="rounded-md border border-line bg-canvas p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ backgroundColor: CLUSTER_COLORS[idx % CLUSTER_COLORS.length] }}
                  />
                  <span className="text-sm font-semibold text-ink">
                    C{c.cluster_id}: {c.label}
                  </span>
                </div>
                <Badge variant={c.baseline_fraud_rate >= 0.1 ? 'rose' : 'neutral'}>
                  {formatPercent(c.baseline_fraud_rate)} fraud
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-ink-muted">
                <span>Avg: {formatCurrency(c.avg_amount)}</span>
                <span>Live: {c.live_tx_count}</span>
                <span>Anomaly: {formatPercent(c.live_avg_anomaly_score, 0)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}
