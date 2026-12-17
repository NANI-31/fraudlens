import * as Dialog from '@radix-ui/react-dialog'
import { AlertTriangle, Layers, ShieldCheck, X } from 'lucide-react'
import { DecisionBadge, RiskTierBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { formatCurrency, formatPercent } from '@/config/constants'

export function RiskEvidenceDrawer({ transaction, open, onOpenChange }) {
  if (!transaction) return null

  const drivers = transaction.top_drivers || []
  const reasons = transaction.anomaly_reasons || []
  const maxAbs = Math.max(...drivers.map((d) => Math.abs(d.contribution)), 0.1)

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs" />
        <Dialog.Content className="fixed top-0 right-0 z-50 flex h-screen w-full max-w-xl flex-col border-l border-line bg-surface shadow-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-line bg-elevated/70 px-6 py-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Dialog.Title className="font-mono text-lg font-bold text-violet-300">
                  {transaction.external_tx_id}
                </Dialog.Title>
                <DecisionBadge decision={transaction.decision} />
                <RiskTierBadge tier={transaction.risk_tier} />
              </div>
              <Dialog.Description className="mt-1 font-mono text-xs text-ink-muted">
                {transaction.account_id} · {new Date(transaction.occurred_at).toLocaleString()}
              </Dialog.Description>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close drawer"
                className="cursor-pointer rounded-md p-1.5 text-ink-muted transition hover:bg-canvas hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="custom-scrollbar stable-scrollbar flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-md border border-line bg-canvas p-3.5">
                <p className="font-mono text-xs text-ink-muted">FRAUD PROB</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
                  {formatPercent(transaction.fraud_probability)}
                </p>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3.5">
                <p className="font-mono text-xs text-ink-muted">ANOMALY</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-300">
                  {formatPercent(transaction.anomaly_score, 0)}
                </p>
              </div>
              <div className="rounded-md border border-violet-500/35 bg-violet-500/12 p-3.5">
                <p className="font-mono text-xs text-violet-300">COMBINED</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-violet-200">
                  {formatPercent(transaction.combined_risk_score)}
                </p>
              </div>
            </div>

            <div className="rounded-md border border-line bg-canvas p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Transaction Context
                </h3>
                {transaction.cluster_label ? (
                  <Badge variant="blue">
                    <Layers className="h-3 w-3" />
                    {transaction.cluster_label}
                  </Badge>
                ) : null}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                <div>
                  <dt className="text-xs text-ink-muted">Amount</dt>
                  <dd className="font-mono font-semibold text-ink">
                    {formatCurrency(transaction.amount, transaction.currency)} (
                    {Number(transaction.amount_ratio_to_avg || 1).toFixed(1)}x avg)
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Channel &amp; Category</dt>
                  <dd className="capitalize text-ink">
                    {transaction.channel.replaceAll('_', ' ')} ·{' '}
                    {transaction.merchant_category.replaceAll('_', ' ')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Geo Routing</dt>
                  <dd className="font-mono text-ink">
                    {transaction.country} (home {transaction.home_country})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">Causal Velocity (1h / 24h)</dt>
                  <dd className="font-mono text-ink">
                    {transaction.velocity_1h} tx / {transaction.velocity_24h} tx
                  </dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Local Feature Attributions
              </h3>
              <div className="space-y-2.5 rounded-md border border-line bg-canvas p-4">
                {drivers.map((drv, idx) => {
                  const widthPct = Math.min(100, (Math.abs(drv.contribution) / maxAbs) * 100)
                  const increases = drv.direction === 'increases_risk'
                  return (
                    <div key={`${drv.feature}-${idx}`} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-medium text-ink">
                          {drv.feature} = <span className="text-ink-muted">{drv.value}</span>
                        </span>
                        <span
                          className={`font-mono font-semibold ${
                            increases ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {drv.contribution >= 0 ? '+' : ''}
                          {drv.contribution.toFixed(3)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-sm bg-elevated">
                        <div
                          className={`h-full rounded-sm ${
                            increases ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.max(8, widthPct)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Anomaly &amp; Rule Signals
              </h3>
              {reasons.length > 0 ? (
                <ul className="space-y-2">
                  {reasons.map((reason) => (
                    <li
                      key={reason}
                      className="flex items-start gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex items-center gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-300">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>No structural Isolation Forest or behavioral anomaly flags triggered.</span>
                </div>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
