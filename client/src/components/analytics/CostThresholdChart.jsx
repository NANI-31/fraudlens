import { formatCurrency } from '@/config/constants'

export function CostThresholdChart({ curve, optimalBlockThreshold }) {
  if (!curve || curve.length === 0) return null

  const width = 560
  const height = 240
  const padL = 62
  const padR = 20
  const padT = 18
  const padB = 36
  const innerW = width - padL - padR
  const innerH = height - padT - padB

  const minTh = Math.min(...curve.map((c) => Number(c.block_threshold)))
  const maxTh = Math.max(...curve.map((c) => Number(c.block_threshold)))
  const thSpan = Math.max(maxTh - minTh, 0.05)

  const maxLoss = Math.max(
    ...curve.map((c) =>
      Math.max(
        Number(c.total_expected_loss),
        Number(c.missed_fraud_loss),
        Number(c.fp_friction_loss),
      ),
    ),
    100,
  )

  const toPoints = (field) =>
    curve
      .map((pt) => {
        const x = padL + ((Number(pt.block_threshold) - minTh) / thSpan) * innerW
        const y = padT + (1 - Number(pt[field]) / maxLoss) * innerH
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')

  const optX =
    optimalBlockThreshold !== undefined
      ? padL + ((Number(optimalBlockThreshold) - minTh) / thSpan) * innerW
      : null

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-md border border-line bg-canvas p-3">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[420px]">
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + (1 - frac) * innerH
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
                  {formatCurrency(frac * maxLoss).replace('.00', '')}
                </text>
              </g>
            )
          })}

          <line x1={padL} y1={padT + innerH} x2={width - padR} y2={padT + innerH} stroke="#2b3c5e" />
          <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#2b3c5e" />

          {optX !== null ? (
            <line
              x1={optX}
              y1={padT}
              x2={optX}
              y2={padT + innerH}
              stroke="#10b981"
              strokeWidth={2}
              strokeDasharray="4 3"
            />
          ) : null}

          <polyline
            fill="none"
            stroke="#7c3aed"
            strokeWidth={2.5}
            points={toPoints('total_expected_loss')}
          />
          <polyline
            fill="none"
            stroke="#f43f5e"
            strokeWidth={1.8}
            strokeDasharray="5 3"
            points={toPoints('missed_fraud_loss')}
          />
          <polyline
            fill="none"
            stroke="#f59e0b"
            strokeWidth={1.8}
            strokeDasharray="5 3"
            points={toPoints('fp_friction_loss')}
          />

          <text
            x={padL + innerW / 2}
            y={height - 8}
            textAnchor="middle"
            className="fill-slate-400 font-mono text-xs"
          >
            Block Threshold ({minTh.toFixed(2)} – {maxTh.toFixed(2)})
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5 text-ink">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
          Total Expected Loss
        </span>
        <span className="inline-flex items-center gap-1.5 text-ink">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          Missed Fraud Chargebacks
        </span>
        <span className="inline-flex items-center gap-1.5 text-ink">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          FP Block Friction
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-emerald-400">
          Optimal Block = {Number(optimalBlockThreshold).toFixed(2)}
        </span>
      </div>
    </div>
  )
}
