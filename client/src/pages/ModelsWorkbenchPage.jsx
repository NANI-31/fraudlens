import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { CheckCircle2, RefreshCw, Save, SlidersHorizontal, Trophy } from 'lucide-react'
import { CostThresholdChart } from '@/components/analytics/CostThresholdChart'
import { DriftPanel } from '@/components/analytics/DriftPanel'
import { PrCurveChart } from '@/components/analytics/PrCurveChart'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { formatCurrency } from '@/config/constants'
import { useAuth } from '@/hooks/useAuth'
import {
  clearPolicyMessage,
  fetchDriftAnalytics,
  fetchModelsOverview,
  saveOrgCostPolicy,
  simulateCostThresholds,
} from '@/store/slices/analyticsSlice'

export default function ModelsWorkbenchPage() {
  const dispatch = useDispatch()
  const { isAdmin } = useAuth()
  const {
    modelsData,
    modelsLoading,
    driftData,
    simulation,
    simulating,
    savingPolicy,
    policyMessage,
    error,
  } = useSelector((state) => state.analytics)

  const [policyForm, setPolicyForm] = useState({
    chargeback_multiplier: 1.25,
    fp_friction_cost: 25,
    manual_review_cost: 8,
    review_catch_rate: 0.85,
  })

  useEffect(() => {
    dispatch(fetchModelsOverview()).then((action) => {
      if (fetchModelsOverview.fulfilled.match(action)) {
        const active = action.payload?.active_cost_policy
        if (active) {
          setPolicyForm({
            chargeback_multiplier: Number(active.chargeback_multiplier ?? 1.25),
            fp_friction_cost: Number(active.fp_friction_cost ?? 25),
            manual_review_cost: Number(active.manual_review_cost ?? 8),
            review_catch_rate: Number(active.review_catch_rate ?? 0.85),
          })
        }
      }
    })
    dispatch(fetchDriftAnalytics())
    dispatch(clearPolicyMessage())
  }, [dispatch])

  const comparison = modelsData?.comparison
  const models = comparison?.models || []
  const winnerName = comparison?.winner_algorithm
  const winnerModel = models.find((m) => m.algorithm === winnerName)
  const topImportances = (winnerModel?.feature_importance || []).slice(0, 8)

  const activeCurve = simulation?.curve || modelsData?.threshold_curve?.curve || []
  const optimalPolicy =
    simulation?.optimal_policy || modelsData?.threshold_curve?.optimal_on_validation

  const handleSimulate = () => {
    dispatch(simulateCostThresholds(policyForm))
  }

  const handleApplyPolicy = () => {
    if (!optimalPolicy) return
    dispatch(
      saveOrgCostPolicy({
        ...policyForm,
        review_threshold: Number(optimalPolicy.review_threshold),
        block_threshold: Number(optimalPolicy.block_threshold),
      }),
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            Calibration, Economics &amp; Drift
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            Models &amp; Cost-Threshold Workbench
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Temporal PR-AUC benchmarks, chargeback vs. friction sliders, and PSI distribution drift.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            dispatch(fetchModelsOverview())
            dispatch(fetchDriftAnalytics())
          }}
          disabled={modelsLoading}
        >
          <RefreshCw className={`h-4 w-4 ${modelsLoading ? 'animate-spin' : ''}`} />
          Sync Telemetry
        </Button>
      </div>

      {error ? (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      {policyMessage ? (
        <div className="flex items-center gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{policyMessage}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Supervised Model Benchmark (Chronological 70 / 15 / 15 Split)</CardTitle>
            <CardDescription>
              Platt sigmoid calibration on validation split; ranked by PR-AUC and Brier Score.
            </CardDescription>
          </div>
          {winnerName ? (
            <Badge variant="emerald">
              <Trophy className="h-3 w-3" />
              WINNER: {winnerName.replaceAll('_', ' ').toUpperCase()}
            </Badge>
          ) : null}
        </CardHeader>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line font-mono text-xs uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 pr-4">Algorithm</th>
                <th className="px-3 py-2.5 text-right">CV PR-AUC</th>
                <th className="px-3 py-2.5 text-right">Test PR-AUC</th>
                <th className="px-3 py-2.5 text-right">ROC-AUC</th>
                <th className="px-3 py-2.5 text-right">Recall@1%FPR</th>
                <th className="py-2.5 pl-3 text-right">Brier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {models.map((m) => {
                const cal = m.test_calibrated || {}
                const isWinner = m.algorithm === winnerName
                return (
                  <tr key={m.algorithm} className={isWinner ? 'bg-violet-500/12' : ''}>
                    <td className="py-3 pr-4 font-semibold capitalize text-ink">
                      {m.algorithm.replaceAll('_', ' ')}{' '}
                      {isWinner ? <Badge variant="blue">ACTIVE</Badge> : null}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-ink-muted">
                      {Number(m.cv_pr_auc).toFixed(4)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold tabular-nums text-violet-300">
                      {Number(cal.pr_auc).toFixed(4)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                      {Number(cal.roc_auc).toFixed(4)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                      {Number(cal.recall_at_1pct_fpr).toFixed(4)}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono tabular-nums text-ink-muted">
                      {Number(cal.brier_score).toFixed(4)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <PrCurveChart models={models} />
        </div>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Top Global Risk Signals</CardTitle>
              <CardDescription>Normalized feature importances for active classifier</CardDescription>
            </div>
          </CardHeader>
          <div className="space-y-3">
            {topImportances.map((item) => {
              const maxImp = Math.max(...topImportances.map((x) => x.importance), 0.05)
              const widthPct = (item.importance / maxImp) * 100
              return (
                <div key={item.feature} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-ink">{item.feature}</span>
                    <span className="font-mono text-violet-300">
                      {(item.importance * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-sm bg-canvas">
                    <div
                      className="h-full rounded-sm bg-accent"
                      style={{ width: `${Math.max(6, widthPct)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Cost-Sensitive Threshold Optimizer (Approve / Review / Block)</CardTitle>
            <CardDescription>
              Tune chargeback vs. false-positive economics to derive optimal routing cutoffs.
            </CardDescription>
          </div>
          {modelsData?.active_cost_policy ? (
            <Badge variant="navy">
              ORG POLICY: REV ≥ {modelsData.active_cost_policy.review_threshold} · BLK ≥{' '}
              {modelsData.active_cost_policy.block_threshold}
            </Badge>
          ) : null}
        </CardHeader>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-3 rounded-md border border-line bg-canvas p-4">
              <div>
                <div className="flex justify-between text-xs font-medium text-ink">
                  <span>Chargeback Multiplier (x Tx Amount)</span>
                  <span className="font-mono font-semibold text-violet-300">
                    {policyForm.chargeback_multiplier.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min="1.0"
                  max="3.5"
                  step="0.05"
                  value={policyForm.chargeback_multiplier}
                  onChange={(e) =>
                    setPolicyForm({
                      ...policyForm,
                      chargeback_multiplier: Number(e.target.value),
                    })
                  }
                  className="mt-1.5 w-full accent-violet-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-ink">
                  <span>False-Positive Block Friction</span>
                  <span className="font-mono font-semibold text-violet-300">
                    ₹{policyForm.fp_friction_cost}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={policyForm.fp_friction_cost}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, fp_friction_cost: Number(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-violet-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-ink">
                  <span>Manual Investigation Cost / Alert</span>
                  <span className="font-mono font-semibold text-violet-300">
                    ₹{policyForm.manual_review_cost}
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="40"
                  step="1"
                  value={policyForm.manual_review_cost}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, manual_review_cost: Number(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-violet-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-ink">
                  <span>Investigator Review Catch Rate</span>
                  <span className="font-mono font-semibold text-violet-300">
                    {(policyForm.review_catch_rate * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.0"
                  step="0.05"
                  value={policyForm.review_catch_rate}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, review_catch_rate: Number(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-violet-500"
                />
              </div>
            </div>

            {optimalPolicy ? (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-md border border-line bg-canvas p-3">
                  <p className="font-mono text-xs text-ink-muted">OPTIMAL CUTOFFS</p>
                  <p className="mt-1 font-mono font-bold text-ink">
                    Rev {optimalPolicy.review_threshold} · Blk {optimalPolicy.block_threshold}
                  </p>
                </div>
                <div className="rounded-md border border-emerald-500/35 bg-emerald-500/10 p-3">
                  <p className="font-mono text-xs text-emerald-300">NET SAVINGS</p>
                  <p className="mt-1 font-mono font-bold text-emerald-200">
                    {formatCurrency(optimalPolicy.net_savings)}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2.5">
              <Button onClick={handleSimulate} disabled={simulating}>
                <SlidersHorizontal className="h-4 w-4" />
                {simulating ? 'Simulating...' : 'Simulate Thresholds'}
              </Button>
              {isAdmin && optimalPolicy ? (
                <Button variant="secondary" onClick={handleApplyPolicy} disabled={savingPolicy}>
                  <Save className="h-4 w-4" />
                  {savingPolicy ? 'Saving...' : 'Apply Policy to Org'}
                </Button>
              ) : null}
            </div>
          </div>

          <div className="lg:col-span-7">
            <CostThresholdChart
              curve={activeCurve}
              optimalBlockThreshold={optimalPolicy?.block_threshold}
            />
          </div>
        </div>
      </Card>

      <DriftPanel driftData={driftData} />
    </div>
  )
}
