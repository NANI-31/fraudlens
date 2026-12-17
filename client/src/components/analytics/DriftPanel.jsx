import { Activity } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'

const STATUS_BADGE = {
  stable: { variant: 'emerald', label: 'STABLE (PSI < 0.10)' },
  moderate_drift: { variant: 'amber', label: 'MODERATE DRIFT (0.10–0.25)' },
  significant_drift: { variant: 'rose', label: 'SIGNIFICANT DRIFT (≥ 0.25)' },
  unavailable: { variant: 'neutral', label: 'UNAVAILABLE' },
}

export function DriftPanel({ driftData }) {
  if (!driftData) return null
  const badge = STATUS_BADGE[driftData.overall_status] || STATUS_BADGE.unavailable

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Population Stability Index (PSI) Drift Monitor</CardTitle>
          <CardDescription>
            Live feature &amp; probability distributions ({driftData.sample_size} rows) vs training
            reference bins ({driftData.reference_rows} rows).
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={badge.variant}>
            <Activity className="h-3 w-3" />
            {badge.label}
          </Badge>
          <Badge variant="neutral">MAX PSI: {Number(driftData.max_psi || 0).toFixed(4)}</Badge>
        </div>
      </CardHeader>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line font-mono text-xs uppercase tracking-wider text-ink-muted">
              <th className="py-2.5 pr-4">Feature / Score</th>
              <th className="px-3 py-2.5 text-right">PSI</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Train Mean</th>
              <th className="px-3 py-2.5 text-right">Live Mean</th>
              <th className="px-3 py-2.5 text-right">Train p95</th>
              <th className="py-2.5 pl-3 text-right">Live p95</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {(driftData.features || []).map((f) => {
              const rowBadge = STATUS_BADGE[f.status] || STATUS_BADGE.stable
              return (
                <tr key={f.feature} className="hover:bg-elevated/60">
                  <td className="py-2.5 pr-4 font-mono text-sm font-semibold text-violet-300">
                    {f.feature}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-ink">
                    {Number(f.psi).toFixed(4)}
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge variant={rowBadge.variant}>{f.status.replaceAll('_', ' ')}</Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-ink-muted">
                    {Number(f.baseline_mean).toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-ink">
                    {Number(f.live_mean).toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-ink-muted">
                    {Number(f.baseline_p95).toFixed(2)}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono text-xs tabular-nums text-ink">
                    {Number(f.live_p95).toFixed(2)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
