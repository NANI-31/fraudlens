import { CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { formatPercent } from '@/config/constants'

export function FeedbackStatsBar({ feedback }) {
  const counts = feedback?.counts || {
    open: 0,
    investigating: 0,
    confirmed_fraud: 0,
    false_positive: 0,
    escalated: 0,
  }

  const activeQueue = counts.open + counts.investigating

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card className="border-l-2 border-l-amber-500 p-4">
        <div className="flex items-center justify-between font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
          <span>Active Queue</span>
          <Clock className="h-4 w-4 text-amber-400" />
        </div>
        <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">{activeQueue}</p>
        <p className="mt-0.5 font-mono text-xs text-ink-muted">
          {counts.open} open · {counts.investigating} active
        </p>
      </Card>

      <Card className="border-l-2 border-l-rose-500 p-4">
        <div className="flex items-center justify-between font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
          <span>Confirmed Fraud</span>
          <ShieldAlert className="h-4 w-4 text-rose-400" />
        </div>
        <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">
          {counts.confirmed_fraud}
        </p>
        <p className="mt-0.5 text-xs text-ink-muted">True positives verified</p>
      </Card>

      <Card className="border-l-2 border-l-emerald-500 p-4">
        <div className="flex items-center justify-between font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
          <span>False Positives</span>
          <XCircle className="h-4 w-4 text-emerald-400" />
        </div>
        <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">
          {counts.false_positive}
        </p>
        <p className="mt-0.5 text-xs text-ink-muted">
          Cleared ({counts.escalated} escalated)
        </p>
      </Card>

      <Card className="border-l-2 border-l-violet-500 p-4">
        <div className="flex items-center justify-between font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
          <span>Team Precision</span>
          <CheckCircle2 className="h-4 w-4 text-accent" />
        </div>
        <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">
          {feedback?.investigator_precision !== null &&
          feedback?.investigator_precision !== undefined
            ? formatPercent(feedback.investigator_precision)
            : '—'}
        </p>
        <p className="mt-0.5 font-mono text-xs text-ink-muted">
          {feedback?.resolved_binary_count ?? 0} binary verdicts
        </p>
      </Card>
    </div>
  )
}
