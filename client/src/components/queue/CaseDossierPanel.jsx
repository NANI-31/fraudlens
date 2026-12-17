import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  ShieldAlert,
  UserCheck,
} from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { AlertStatusBadge, DecisionBadge, RiskTierBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { formatCurrency, formatPercent } from '@/config/constants'
import { useAuth } from '@/hooks/useAuth'
import { claimAlert, generateCaseBrief, resolveAlert } from '@/store/slices/queueSlice'

const OUTCOME_OPTIONS = [
  { value: 'confirmed_fraud', label: 'Confirmed Fraud (True Positive)' },
  { value: 'false_positive', label: 'False Positive (Legitimate)' },
  { value: 'escalated', label: 'Escalate to Compliance' },
]

const REASON_OPTIONS = [
  { value: 'ACCOUNT_TAKEOVER', label: 'Account Takeover' },
  { value: 'CARD_TESTING_BURST', label: 'Card Testing / Velocity Burst' },
  { value: 'CROSS_BORDER_ANOMALY', label: 'Cross-Border Geo Anomaly' },
  { value: 'CUSTOMER_TRAVEL', label: 'Verified Customer Travel' },
  { value: 'WHITELISTED_MERCHANT', label: 'Known Trusted Merchant' },
  { value: 'HIGH_VALUE_REVIEW', label: 'High-Value Manual Verification' },
]

export function CaseDossierPanel({ onResolved }) {
  const dispatch = useDispatch()
  const { canInvestigate } = useAuth()
  const { selectedDetail, detailLoading, actionLoading, briefLoading, briefResult } = useSelector(
    (state) => state.queue,
  )

  const existingInv = selectedDetail?.investigation
  const [outcome, setOutcome] = useState(existingInv?.outcome || 'confirmed_fraud')
  const [reasonCode, setReasonCode] = useState(existingInv?.reason_code || 'ACCOUNT_TAKEOVER')
  const [notes, setNotes] = useState(existingInv?.notes || '')

  if (detailLoading) {
    return (
      <Card className="flex min-h-[420px] items-center justify-center">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-accent" />
        <span className="font-mono text-sm text-ink-muted">Loading case telemetry...</span>
      </Card>
    )
  }

  const alert = selectedDetail?.alert
  if (!alert) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Select an alert from the triage queue"
        description="Click any alert on the left to inspect its ML drivers, anomaly flags, case brief, and submit a verdict."
      />
    )
  }

  const tx = selectedDetail?.transaction
  const drivers = selectedDetail?.top_drivers || []
  const reasons = selectedDetail?.anomaly_reasons || []
  const briefText = briefResult?.brief || existingInv?.llm_case_brief

  const handleSubmit = async (e) => {
    e.preventDefault()
    const action = await dispatch(
      resolveAlert({
        alertId: alert.id,
        outcome,
        reason_code: reasonCode,
        notes,
      }),
    )
    if (resolveAlert.fulfilled.match(action)) {
      onResolved?.()
    }
  }

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-lg font-bold text-violet-300">{alert.transaction_id}</h2>
            <DecisionBadge decision={alert.decision} />
            <RiskTierBadge tier={alert.risk_tier} />
            <AlertStatusBadge status={alert.status} />
          </div>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            {tx
              ? `${formatCurrency(tx.amount, tx.currency)} · ${tx.channel} · ${tx.merchant_category.replaceAll('_', ' ')} (${tx.country} vs ${tx.home_country})`
              : alert.account_id}
          </p>
        </div>

        {canInvestigate && alert.status === 'open' ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={actionLoading}
            onClick={() => dispatch(claimAlert(alert.id))}
          >
            <UserCheck className="h-4 w-4 text-accent" />
            Claim Alert
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-md border border-line bg-canvas p-3">
          <p className="font-mono text-xs text-ink-muted">FRAUD PROB</p>
          <p className="mt-1 font-mono text-lg font-bold text-ink">
            {formatPercent(alert.fraud_probability)}
          </p>
        </div>
        <div className="rounded-md border border-line bg-canvas p-3">
          <p className="font-mono text-xs text-ink-muted">ANOMALY</p>
          <p className="mt-1 font-mono text-lg font-bold text-amber-300">
            {formatPercent(alert.anomaly_score, 0)}
          </p>
        </div>
        <div className="rounded-md border border-violet-500/45 bg-gradient-to-br from-violet-700/35 via-indigo-900/35 to-slate-900/80 p-3">
          <p className="font-mono text-xs text-violet-300">PRIORITY</p>
          <p className="mt-1 font-mono text-lg font-bold text-violet-200">
            {Number(alert.priority_score).toFixed(2)}
          </p>
        </div>
        <div className="rounded-md border border-line bg-canvas p-3">
          <p className="font-mono text-xs text-ink-muted">VEL (1H/24H)</p>
          <p className="mt-1 font-mono text-lg font-bold text-ink">
            {tx?.velocity_1h ?? 0} / {tx?.velocity_24h ?? 0}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-md border border-line bg-canvas p-4">
          <h3 className="mb-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Top Local Drivers
          </h3>
          <div className="space-y-2">
            {drivers.map((d, idx) => (
              <div
                key={`${d.feature}-${idx}`}
                className="flex items-center justify-between text-xs"
              >
                <span className="font-mono text-ink">
                  {d.feature} = {d.value}
                </span>
                <span
                  className={`font-mono font-semibold ${
                    d.direction === 'increases_risk' ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {d.contribution >= 0 ? '+' : ''}
                  {d.contribution.toFixed(3)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-md border border-line bg-canvas p-4">
          <h3 className="mb-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Anomaly Flags
          </h3>
          {reasons.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-amber-200">
              {reasons.map((r) => (
                <li key={r} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-muted">No anomaly flags triggered.</p>
          )}
        </div>
      </div>

      <div className="rounded-md border border-line bg-elevated/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold text-ink">Evidence Case Brief</h3>
            {briefResult?.source ? <Badge variant="blue">{briefResult.source}</Badge> : null}
          </div>
          {canInvestigate ? (
            <Button
              variant="secondary"
              size="xs"
              disabled={briefLoading}
              onClick={() => dispatch(generateCaseBrief(alert.id))}
            >
              {briefLoading ? 'Generating...' : 'Generate Brief'}
            </Button>
          ) : null}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {briefText ||
            'Synthesize pre-computed ML probabilities, velocity, and anomaly flags into an audit-ready case summary.'}
        </p>
      </div>

      {canInvestigate ? (
        <form onSubmit={handleSubmit} className="space-y-4 rounded-md border border-line bg-canvas p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Investigator Resolution
            </h3>
            {existingInv ? (
              <Badge variant="emerald">
                <CheckCircle2 className="h-3 w-3" />
                Resolved
              </Badge>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-xs text-ink-muted">Verdict</label>
              <Select value={outcome} onValueChange={setOutcome} options={OUTCOME_OPTIONS} />
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs text-ink-muted">Reason Code</label>
              <Select value={reasonCode} onValueChange={setReasonCode} options={REASON_OPTIONS} />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document verification notes or chargeback evidence..."
              className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={actionLoading}>
              <ShieldAlert className="h-4 w-4" />
              {actionLoading ? 'Saving Verdict...' : 'Save Verdict'}
            </Button>
          </div>
        </form>
      ) : (
        <div className="rounded-md border border-line bg-canvas px-4 py-3 text-sm text-ink-muted">
          Read-only access: only <span className="font-semibold text-ink">Investigator</span> or{' '}
          <span className="font-semibold text-ink">Admin</span> roles can resolve alerts.
        </div>
      )}
    </Card>
  )
}
