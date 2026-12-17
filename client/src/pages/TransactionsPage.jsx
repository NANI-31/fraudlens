import * as Tabs from '@radix-ui/react-tabs'
import { useCallback, useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useSearchParams } from 'react-router'
import { ArrowLeftRight, FileUp, RefreshCw, Search, Zap } from 'lucide-react'
import { CsvUploadPanel } from '@/components/transactions/CsvUploadPanel'
import { LiveScorerForm } from '@/components/transactions/LiveScorerForm'
import { RiskEvidenceDrawer } from '@/components/transactions/RiskEvidenceDrawer'
import { TransactionTable } from '@/components/transactions/TransactionTable'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import {
  CHANNEL_OPTIONS,
  DECISION_OPTIONS,
  MERCHANT_CATEGORY_OPTIONS,
  RISK_TIER_OPTIONS,
} from '@/config/constants'
import { fetchTransactions, setSelectedTransaction } from '@/store/slices/transactionsSlice'

const VALID_TABS = new Set(['ledger', 'scorer', 'upload'])

export default function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab') || 'ledger'
  const activeTab = VALID_TABS.has(rawTab) ? rawTab : 'ledger'

  const [decision, setDecision] = useState('')
  const [riskTier, setRiskTier] = useState('')
  const [channel, setChannel] = useState('')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [skip, setSkip] = useState(0)

  const dispatch = useDispatch()
  const { items, total, limit, loading, error, selectedTransaction } = useSelector(
    (state) => state.transactions,
  )

  const loadLedger = useCallback(
    (nextSkip = skip) => {
      dispatch(
        fetchTransactions({
          decision,
          risk_tier: riskTier,
          channel,
          merchant_category: category,
          search,
          skip: nextSkip,
          limit: 25,
        }),
      )
    },
    [dispatch, decision, riskTier, channel, category, search, skip],
  )

  useEffect(() => {
    loadLedger(skip)
  }, [loadLedger, skip])

  const handleTabChange = (nextTab) => {
    if (nextTab === 'ledger') {
      setSearchParams({}, { replace: true })
    } else {
      setSearchParams({ tab: nextTab }, { replace: true })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            Stream &amp; Ingestion Console
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            Transactions &amp; Scoring
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Inspect telemetry rows, simulate real-time ML risk decisions, or run async CSV batches.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={() => loadLedger(skip)} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <Tabs.Root value={activeTab} onValueChange={handleTabChange}>
        {/* Segmented Pill Switcher */}
        <Tabs.List className="inline-flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1">
          {[
            { value: 'ledger', label: 'Transaction Ledger', icon: ArrowLeftRight },
            { value: 'scorer', label: 'Live Risk Scorer', icon: Zap },
            { value: 'upload', label: 'Batch CSV Upload', icon: FileUp },
          ].map((tab) => {
            const Icon = tab.icon
            return (
              <Tabs.Trigger
                key={tab.value}
                value={tab.value}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium text-ink-muted transition hover:text-ink data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:to-indigo-600 data-[state=active]:font-semibold data-[state=active]:text-white data-[state=active]:shadow-sm"
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </Tabs.Trigger>
            )
          })}
        </Tabs.List>

        <Tabs.Content value="ledger" className="mt-5 space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 md:grid-cols-5">
              <div className="relative md:col-span-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-ink-muted" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSkip(0)
                    setSearch(e.target.value)
                  }}
                  placeholder="TX or Account ID..."
                  className="w-full rounded-md border border-line bg-canvas py-2 pr-3 pl-9 font-mono text-sm text-ink outline-none focus:border-accent"
                />
              </div>

              <Select
                value={decision}
                onValueChange={(v) => {
                  setSkip(0)
                  setDecision(v)
                }}
                options={DECISION_OPTIONS}
                ariaLabel="Filter by decision"
              />
              <Select
                value={riskTier}
                onValueChange={(v) => {
                  setSkip(0)
                  setRiskTier(v)
                }}
                options={RISK_TIER_OPTIONS}
                ariaLabel="Filter by risk tier"
              />
              <Select
                value={channel}
                onValueChange={(v) => {
                  setSkip(0)
                  setChannel(v)
                }}
                options={CHANNEL_OPTIONS}
                ariaLabel="Filter by channel"
              />
              <Select
                value={category}
                onValueChange={(v) => {
                  setSkip(0)
                  setCategory(v)
                }}
                options={MERCHANT_CATEGORY_OPTIONS}
                ariaLabel="Filter by category"
              />
            </div>
          </Card>

          {error ? (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {error}
            </div>
          ) : null}

          <TransactionTable
            items={items}
            total={total}
            skip={skip}
            limit={limit}
            loading={loading}
            onPageChange={(nextSkip) => setSkip(nextSkip)}
            onInspect={(tx) => dispatch(setSelectedTransaction(tx))}
          />
        </Tabs.Content>

        <Tabs.Content value="scorer" className="mt-5">
          <LiveScorerForm onScored={() => loadLedger(0)} />
        </Tabs.Content>

        <Tabs.Content value="upload" className="mt-5">
          <CsvUploadPanel onBatchComplete={() => loadLedger(0)} />
        </Tabs.Content>
      </Tabs.Root>

      <RiskEvidenceDrawer
        transaction={selectedTransaction}
        open={Boolean(selectedTransaction)}
        onOpenChange={(open) => {
          if (!open) dispatch(setSelectedTransaction(null))
        }}
      />
    </div>
  )
}
