export const ROLES = ['admin', 'investigator', 'analyst']

export const DECISION_OPTIONS = [
  { value: '', label: 'All Decisions' },
  { value: 'block', label: 'Block' },
  { value: 'review', label: 'Review' },
  { value: 'approve', label: 'Approve' },
]

export const RISK_TIER_OPTIONS = [
  { value: '', label: 'All Risk Tiers' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

export const CHANNEL_OPTIONS = [
  { value: '', label: 'All Channels' },
  { value: 'card_present', label: 'Card Present' },
  { value: 'online', label: 'Online' },
  { value: 'wire', label: 'Wire' },
  { value: 'wallet', label: 'Wallet' },
]

export const MERCHANT_CATEGORY_OPTIONS = [
  { value: '', label: 'All Categories' },
  { value: 'retail', label: 'Retail' },
  { value: 'travel', label: 'Travel' },
  { value: 'digital_goods', label: 'Digital Goods' },
  { value: 'crypto_exchange', label: 'Crypto Exchange' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'wire_transfer', label: 'Wire Transfer' },
]

export const ALERT_STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'open', label: 'Open' },
  { value: 'investigating', label: 'Investigating' },
  { value: 'confirmed_fraud', label: 'Confirmed Fraud' },
  { value: 'false_positive', label: 'False Positive' },
  { value: 'escalated', label: 'Escalated' },
]

export function formatCurrency(amount, currency = 'INR') {
  const num = Number(amount || 0)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(num)
}

export function formatPercent(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—'
  }
  return `${(Number(value) * 100).toFixed(digits)}%`
}
