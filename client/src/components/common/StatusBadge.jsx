import { Badge } from '@/components/ui/Badge'

const DECISION_MAP = {
  approve: { variant: 'emerald', label: 'APPROVE' },
  review: { variant: 'amber', label: 'REVIEW' },
  block: { variant: 'rose', label: 'BLOCK' },
}

const TIER_MAP = {
  low: { variant: 'neutral', label: 'LOW' },
  medium: { variant: 'blue', label: 'MEDIUM' },
  high: { variant: 'amber', label: 'HIGH' },
  critical: { variant: 'rose', label: 'CRITICAL' },
}

const ALERT_MAP = {
  open: { variant: 'amber', label: 'OPEN' },
  investigating: { variant: 'blue', label: 'INVESTIGATING' },
  confirmed_fraud: { variant: 'rose', label: 'CONFIRMED FRAUD' },
  false_positive: { variant: 'emerald', label: 'FALSE POSITIVE' },
  escalated: { variant: 'navy', label: 'ESCALATED' },
}

export function DecisionBadge({ decision }) {
  const cfg = DECISION_MAP[decision] || { variant: 'neutral', label: decision || '—' }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}

export function RiskTierBadge({ tier }) {
  const cfg = TIER_MAP[tier] || { variant: 'neutral', label: tier || '—' }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}

export function AlertStatusBadge({ status }) {
  const cfg = ALERT_MAP[status] || { variant: 'neutral', label: status || '—' }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}
