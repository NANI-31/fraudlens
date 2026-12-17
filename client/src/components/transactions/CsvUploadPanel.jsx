import { useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { CheckCircle2, Download, FileUp, Loader2, UploadCloud } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { useJobPolling } from '@/hooks/useJobPolling'
import { uploadTransactionsCsv } from '@/store/slices/transactionsSlice'

const SAMPLE_CSV = [
  'external_tx_id,account_id,amount,currency,merchant_category,channel,country,home_country,device_trusted,occurred_at',
  'BATCH-101,ACCT-901,34.90,INR,retail,card_present,IN,IN,true,2026-12-15T14:10:00Z',
  'BATCH-102,ACCT-901,2900.00,INR,crypto_exchange,wire,NG,IN,false,2026-12-15T02:15:00Z',
  'BATCH-103,ACCT-902,118.40,INR,travel,online,IN,IN,true,2026-12-15T16:40:00Z',
].join('\n')

export function CsvUploadPanel({ onBatchComplete }) {
  const inputRef = useRef(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const dispatch = useDispatch()
  const { uploadingCsv, uploadError, activeJob } = useSelector((state) => state.transactions)

  useJobPolling(activeJob, onBatchComplete)

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'fraudlens_sample_batch.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleUpload = async () => {
    if (!selectedFile) return
    const action = await dispatch(uploadTransactionsCsv(selectedFile))
    if (uploadTransactionsCsv.fulfilled.match(action)) {
      setSelectedFile(null)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader>
          <div>
            <CardTitle>Async CSV Ingestion Pipeline</CardTitle>
            <CardDescription>
              Archives CSVs in Cloudflare R2/storage, enriches causal velocity windows, and scores
              via BackgroundTasks.
            </CardDescription>
          </div>
          <Button variant="secondary" size="sm" onClick={handleDownloadSample}>
            <Download className="h-4 w-4" />
            Sample CSV
          </Button>
        </CardHeader>

        {uploadError ? (
          <div className="mb-4 rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
            {uploadError}
          </div>
        ) : null}

        <div className="rounded-md border border-dashed border-line bg-canvas p-8 text-center">
          <UploadCloud className="mx-auto h-10 w-10 text-accent" />
          <p className="mt-3 text-sm font-semibold text-ink">
            {selectedFile ? selectedFile.name : 'Select a transaction CSV (up to 5,000 rows)'}
          </p>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            external_tx_id, account_id, amount, merchant_category, channel, country, home_country,
            device_trusted, occurred_at
          </p>

          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            className="hidden"
          />

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Button variant="secondary" onClick={() => inputRef.current?.click()}>
              <FileUp className="h-4 w-4" />
              Choose CSV
            </Button>
            <Button disabled={!selectedFile || uploadingCsv} onClick={handleUpload}>
              {uploadingCsv ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                'Start Batch Scoring'
              )}
            </Button>
          </div>
        </div>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader>
          <div>
            <CardTitle>Batch Job Telemetry</CardTitle>
            <CardDescription>Automatic 1.5s background worker polling</CardDescription>
          </div>
          {activeJob ? (
            <Badge
              variant={
                activeJob.status === 'completed'
                  ? 'emerald'
                  : activeJob.status === 'failed'
                    ? 'rose'
                    : 'blue'
              }
            >
              {activeJob.status.toUpperCase()}
            </Badge>
          ) : null}
        </CardHeader>

        {activeJob ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-muted">Progress</span>
                <span className="font-mono text-xs font-semibold text-ink">
                  {activeJob.processed_rows} / {activeJob.total_rows} ({activeJob.progress}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-sm bg-canvas">
                <div
                  className="h-full rounded-sm bg-accent transition-all"
                  style={{ width: `${activeJob.progress}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="font-mono text-xs text-ink-muted">ALERTS CREATED</p>
                <p className="mt-1 font-mono text-lg font-bold text-amber-300">
                  {activeJob.alerts_created}
                </p>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="font-mono text-xs text-ink-muted">JOB ID</p>
                <p className="mt-1 truncate font-mono text-xs text-ink">{activeJob.id}</p>
              </div>
            </div>

            {activeJob.status === 'completed' ? (
              <div className="flex items-center gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Batch scoring completed and ledger updated.</span>
              </div>
            ) : null}

            {activeJob.error_message ? (
              <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
                {activeJob.error_message}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-line bg-canvas/70 p-8 text-center text-sm text-ink-muted">
            Upload a CSV to monitor asynchronous scoring progress and alert generation.
          </div>
        )}
      </Card>
    </div>
  )
}
