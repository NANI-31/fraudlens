import { ChevronLeft, ChevronRight, Eye, ShieldAlert } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { DecisionBadge, RiskTierBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/Button'
import { formatCurrency, formatPercent } from '@/config/constants'

export function TransactionTable({
  items,
  total,
  skip,
  limit,
  loading,
  onPageChange,
  onInspect,
}) {
  if (!loading && items.length === 0) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="No matching transactions"
        description="Adjust your filters or submit a new transaction in the Live Risk Scorer tab."
      />
    )
  }

  const startNum = total === 0 ? 0 : skip + 1
  const endNum = Math.min(skip + items.length, total)

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-elevated/80 font-mono text-xs uppercase tracking-wider text-ink-muted">
              <th className="py-3 pr-3 pl-4">Tx ID</th>
              <th className="px-3 py-3">Account</th>
              <th className="px-3 py-3 text-right">Amount</th>
              <th className="px-3 py-3">Channel / Category</th>
              <th className="px-3 py-3">Geo / Device</th>
              <th className="px-3 py-3 text-right">Fraud Prob</th>
              <th className="px-3 py-3 text-right">Anomaly</th>
              <th className="px-3 py-3">Decision</th>
              <th className="px-3 py-3">Tier</th>
              <th className="py-3 pr-4 pl-3 text-right">Telemetry</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {items.map((tx) => (
              <tr
                key={tx.external_tx_id}
                onClick={() => onInspect(tx)}
                className="cursor-pointer transition hover:bg-elevated/70"
              >
                <td className="py-3 pr-3 pl-4 font-mono text-sm font-semibold text-violet-300">
                  {tx.external_tx_id}
                </td>
                <td className="px-3 py-3 font-mono text-xs text-ink-muted">{tx.account_id}</td>
                <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatCurrency(tx.amount, tx.currency)}
                </td>
                <td className="px-3 py-3">
                  <span className="block capitalize text-ink">
                    {tx.merchant_category.replaceAll('_', ' ')}
                  </span>
                  <span className="font-mono text-xs capitalize text-ink-muted">
                    {tx.channel.replaceAll('_', ' ')}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <span className="font-mono text-xs text-ink">
                    {tx.country}
                    {tx.country !== tx.home_country ? (
                      <span className="ml-1 text-rose-400">(!= {tx.home_country})</span>
                    ) : null}
                  </span>
                  <span className="block text-xs text-ink-muted">
                    {tx.device_trusted ? 'Trusted device' : 'Untrusted device'}
                  </span>
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                  {formatPercent(tx.fraud_probability)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-amber-300">
                  {formatPercent(tx.anomaly_score, 0)}
                </td>
                <td className="px-3 py-3">
                  <DecisionBadge decision={tx.decision} />
                </td>
                <td className="px-3 py-3">
                  <RiskTierBadge tier={tx.risk_tier} />
                </td>
                <td className="py-3 pr-4 pl-3 text-right">
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={(e) => {
                      e.stopPropagation()
                      onInspect(tx)
                    }}
                  >
                    <Eye className="h-3.5 w-3.5 text-accent" />
                    Inspect
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-muted">
        <span className="font-mono text-xs">
          ROWS {startNum}–{endNum} OF {total}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={skip <= 0 || loading}
            onClick={() => onPageChange(Math.max(0, skip - limit))}
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={skip + items.length >= total || loading}
            onClick={() => onPageChange(skip + limit)}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
