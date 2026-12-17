import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router'
import { AlertTriangle, Gauge, ShieldAlert, Sparkles, Zap } from 'lucide-react'
import { DecisionBadge, RiskTierBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import {
  CHANNEL_OPTIONS,
  MERCHANT_CATEGORY_OPTIONS,
  formatCurrency,
  formatPercent,
} from '@/config/constants'
import { scoreSingleTransaction } from '@/store/slices/transactionsSlice'

const CATEGORY_CHOICES = MERCHANT_CATEGORY_OPTIONS.filter((o) => o.value !== '')
const CHANNEL_CHOICES = CHANNEL_OPTIONS.filter((o) => o.value !== '')

const PRESETS = [
  {
    label: 'Safe Retail',
    values: {
      account_id: 'ACCT-0102',
      amount: '42.50',
      merchant_category: 'retail',
      channel: 'card_present',
      country: 'US',
      home_country: 'US',
      device_trusted: true,
      velocity_1h: '0',
      velocity_24h: '1',
      account_avg_amount: '48.00',
      hour_utc: '14:20',
    },
  },
  {
    label: 'Cross-Border Wire',
    values: {
      account_id: 'ACCT-0445',
      amount: '2450.00',
      merchant_category: 'wire_transfer',
      channel: 'wire',
      country: 'NG',
      home_country: 'US',
      device_trusted: false,
      velocity_1h: '4',
      velocity_24h: '6',
      account_avg_amount: '75.00',
      hour_utc: '02:15',
    },
  },
  {
    label: 'Midnight Crypto Burst',
    values: {
      account_id: 'ACCT-0881',
      amount: '3800.00',
      merchant_category: 'crypto_exchange',
      channel: 'online',
      country: 'RU',
      home_country: 'US',
      device_trusted: false,
      velocity_1h: '5',
      velocity_24h: '9',
      account_avg_amount: '95.00',
      hour_utc: '03:05',
    },
  },
]

export function LiveScorerForm({ onScored }) {
  const dispatch = useDispatch()
  const { scoringLoading, scoringError, lastScoredResult } = useSelector(
    (state) => state.transactions,
  )

  const [form, setForm] = useState(() => ({
    external_tx_id: `LIVE-${Date.now().toString().slice(-6)}`,
    ...PRESETS[1].values,
  }))

  const applyPreset = (preset) => {
    setForm({
      external_tx_id: `LIVE-${Date.now().toString().slice(-6)}`,
      ...preset.values,
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const [hh, mm] = (form.hour_utc || '12:00').split(':').map((n) => Number(n) || 0)
    const now = new Date()
    const occurredAt = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hh, mm, 0),
    ).toISOString()

    const action = await dispatch(
      scoreSingleTransaction({
        external_tx_id: form.external_tx_id.trim(),
        account_id: form.account_id.trim(),
        amount: Number(form.amount),
        currency: 'INR',
        merchant_category: form.merchant_category,
        channel: form.channel,
        country: form.country.trim().toUpperCase(),
        home_country: form.home_country.trim().toUpperCase(),
        device_trusted: Boolean(form.device_trusted),
        occurred_at: occurredAt,
        velocity_1h: Number(form.velocity_1h),
        velocity_24h: Number(form.velocity_24h),
        account_avg_amount: Number(form.account_avg_amount),
      }),
    )
    if (scoreSingleTransaction.fulfilled.match(action)) {
      setForm((prev) => ({
        ...prev,
        external_tx_id: `LIVE-${Date.now().toString().slice(-6)}`,
      }))
      onScored?.()
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader>
          <div>
            <CardTitle>Real-Time Risk Scoring Console</CardTitle>
            <CardDescription>
              Evaluate transaction payloads against the active ML bundle and cost thresholds.
            </CardDescription>
          </div>
        </CardHeader>

        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-ink-muted">SCENARIOS:</span>
          {PRESETS.map((p) => (
            <Button key={p.label} variant="secondary" size="xs" onClick={() => applyPreset(p)}>
              <Sparkles className="h-3 w-3 text-accent" />
              {p.label}
            </Button>
          ))}
        </div>

        {scoringError ? (
          <div className="mb-4 rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
            {scoringError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">Transaction ID</label>
            <input
              type="text"
              required
              value={form.external_tx_id}
              onChange={(e) => setForm({ ...form, external_tx_id: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">Account ID</label>
            <input
              type="text"
              required
              value={form.account_id}
              onChange={(e) => setForm({ ...form, account_id: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">Amount (INR)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">
              Account Avg (INR)
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={form.account_avg_amount}
              onChange={(e) => setForm({ ...form, account_avg_amount: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">
              Merchant Category
            </label>
            <Select
              value={form.merchant_category}
              onValueChange={(v) => setForm({ ...form, merchant_category: v })}
              options={CATEGORY_CHOICES}
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">Channel</label>
            <Select
              value={form.channel}
              onValueChange={(v) => setForm({ ...form, channel: v })}
              options={CHANNEL_CHOICES}
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">
              Origin Country
            </label>
            <input
              type="text"
              maxLength={3}
              required
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm uppercase text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">Home Country</label>
            <input
              type="text"
              maxLength={3}
              required
              value={form.home_country}
              onChange={(e) => setForm({ ...form, home_country: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm uppercase text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">
              Velocity (1h / 24h)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                required
                value={form.velocity_1h}
                onChange={(e) => setForm({ ...form, velocity_1h: e.target.value })}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
              />
              <input
                type="number"
                min="0"
                required
                value={form.velocity_24h}
                onChange={(e) => setForm({ ...form, velocity_24h: e.target.value })}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-ink-muted">UTC Timestamp</label>
            <input
              type="time"
              value={form.hour_utc}
              onChange={(e) => setForm({ ...form, hour_utc: e.target.value })}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm">
              <input
                type="checkbox"
                checked={form.device_trusted}
                onChange={(e) => setForm({ ...form, device_trusted: e.target.checked })}
                className="h-4 w-4 rounded border-line bg-elevated accent-violet-500"
              />
              <span className="font-medium text-ink">Device fingerprint is verified/trusted</span>
            </label>
          </div>

          <div className="sm:col-span-2">
            <Button type="submit" size="lg" className="w-full" disabled={scoringLoading}>
              <Zap className="h-4 w-4" />
              {scoringLoading ? 'Scoring...' : 'Execute Real-Time Score'}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader>
          <div>
            <CardTitle>Telemetry Output</CardTitle>
            <CardDescription>Calibrated probability + IsolationForest anomaly</CardDescription>
          </div>
          {lastScoredResult ? (
            <Badge variant="blue">
              <Gauge className="h-3 w-3" />
              {lastScoredResult.latency_ms.toFixed(2)} ms
            </Badge>
          ) : null}
        </CardHeader>

        {lastScoredResult ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-canvas p-4">
              <div>
                <p className="font-mono text-sm font-bold text-violet-300">
                  {lastScoredResult.transaction_id}
                </p>
                <p className="font-mono text-xs text-ink-muted">
                  {formatCurrency(lastScoredResult.amount, lastScoredResult.currency)} ·{' '}
                  {lastScoredResult.cluster_label}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <DecisionBadge decision={lastScoredResult.decision} />
                <RiskTierBadge tier={lastScoredResult.risk_tier} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="font-mono text-xs text-ink-muted">PROB</p>
                <p className="mt-1 font-mono text-lg font-bold text-ink">
                  {formatPercent(lastScoredResult.fraud_probability)}
                </p>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="font-mono text-xs text-ink-muted">ANOMALY</p>
                <p className="mt-1 font-mono text-lg font-bold text-amber-300">
                  {formatPercent(lastScoredResult.anomaly_score, 0)}
                </p>
              </div>
              <div className="rounded-md border border-violet-500/35 bg-violet-500/12 p-3">
                <p className="font-mono text-xs text-violet-300">COMBINED</p>
                <p className="mt-1 font-mono text-lg font-bold text-violet-200">
                  {formatPercent(lastScoredResult.combined_risk_score)}
                </p>
              </div>
            </div>

            {lastScoredResult.alert_created ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-200">
                <span className="inline-flex items-center gap-2 font-medium">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                  Alert routed to queue
                </span>
                <Link to="/queue" className="font-mono text-xs font-semibold text-accent hover:underline">
                  OPEN QUEUE →
                </Link>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                Top Local Drivers
              </p>
              {(lastScoredResult.top_drivers || []).map((d, i) => (
                <div
                  key={`${d.feature}-${i}`}
                  className="flex items-center justify-between rounded-md border border-line bg-canvas px-3 py-1.5 text-xs"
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

            {(lastScoredResult.anomaly_reasons || []).length > 0 ? (
              <div className="space-y-1.5">
                <p className="font-mono text-xs uppercase tracking-wider text-ink-muted">
                  Triggered Signals
                </p>
                {lastScoredResult.anomaly_reasons.map((r) => (
                  <p key={r} className="flex items-start gap-1.5 text-xs text-amber-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{r}</span>
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-line bg-canvas/70 p-8 text-center text-sm text-ink-muted">
            Execute a transaction payload to inspect real-time risk fusion and local attributions.
          </div>
        )}
      </Card>
    </div>
  )
}
