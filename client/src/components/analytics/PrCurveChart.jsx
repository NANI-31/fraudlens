import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'

const SERIES_COLORS = ['#7c3aed', '#3b82f6']

export function PrCurveChart({ models }) {
  if (!models || models.length === 0) return null

  const width = 560
  const height = 250
  const padL = 48
  const padR = 20
  const padT = 18
  const padB = 36
  const innerW = width - padL - padR
  const innerH = height - padT - padB

  const toPoints = (curve) =>
    (curve || [])
      .map((pt) => {
        const x = padL + Number(pt.recall) * innerW
        const y = padT + (1 - Number(pt.precision)) * innerH
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Precision-Recall Curves (Holdout Split)</CardTitle>
          <CardDescription>
            Imbalance-first evaluation: PR-AUC ranks classifiers without accuracy distortion.
          </CardDescription>
        </div>
      </CardHeader>

      <div className="overflow-x-auto rounded-md border border-line bg-canvas p-3">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[420px]">
          {[0, 0.25, 0.5, 0.75, 1].map((v) => {
            const y = padT + (1 - v) * innerH
            return (
              <g key={v}>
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
                  {v.toFixed(2)}
                </text>
              </g>
            )
          })}

          <line x1={padL} y1={padT + innerH} x2={width - padR} y2={padT + innerH} stroke="#2b3c5e" />
          <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#2b3c5e" />

          {models.map((m, idx) => (
            <polyline
              key={m.algorithm}
              fill="none"
              stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
              strokeWidth={2.5}
              points={toPoints(m.pr_curve)}
            />
          ))}

          <text
            x={padL + innerW / 2}
            y={height - 8}
            textAnchor="middle"
            className="fill-slate-400 font-mono text-xs"
          >
            Recall (True Positive Rate)
          </text>
        </svg>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs">
        {models.map((m, idx) => (
          <div key={m.algorithm} className="inline-flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
            />
            <span className="font-medium capitalize text-ink">
              {m.algorithm.replaceAll('_', ' ')}
            </span>
            <span className="font-mono text-ink-muted">
              (PR-AUC {Number(m.test_calibrated?.pr_auc || 0).toFixed(4)})
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}
