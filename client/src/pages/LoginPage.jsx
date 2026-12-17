import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Link, Navigate, useNavigate } from 'react-router'
import { Activity, Lock, LogIn, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/hooks/useAuth'
import { clearAuthError, loginUser } from '@/store/slices/authSlice'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { isAuthenticated, loading, error } = useAuth()

  useEffect(() => {
    dispatch(clearAuthError())
  }, [dispatch])

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const action = await dispatch(loginUser({ email, password }))
    if (loginUser.fulfilled.match(action)) {
      navigate('/dashboard', { replace: true })
    }
  }

  return (
    <div className="soc-grid-bg flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-4xl space-y-6">
        {/* Top SOC Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface/90 px-5 py-3 backdrop-blur-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-violet-600 to-blue-700 text-white shadow-sm">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="font-mono text-base font-bold tracking-tight text-ink">
              FRAUDLENS<span className="text-accent">.SOC</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <Activity className="h-3.5 w-3.5" />
              ML + IsolationForest Ready
            </span>
            <span className="hidden text-line sm:inline">|</span>
            <span className="hidden sm:inline">Chronological Split · Zero Leakage</span>
          </div>
        </div>

        {/* Centered Bento Auth Console */}
        <div className="grid overflow-hidden rounded-lg border border-line bg-surface shadow-2xl md:grid-cols-12">
          <div className="border-b border-line bg-gradient-to-br from-elevated/90 via-surface to-canvas p-7 md:col-span-5 md:border-r md:border-b-0">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
              Risk Operations Terminal
            </p>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink">
              Detect fraud without blocking real customers.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Calibrated supervised risk scoring, unsupervised outlier detection, and dual
              Approve/Review/Block economics in one command studio.
            </p>

            <div className="mt-7 grid grid-cols-2 gap-3 font-mono text-xs">
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="text-ink-muted">LATENCY</p>
                <p className="mt-1 text-base font-bold text-ink">&lt; 50ms</p>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="text-ink-muted">RANK METRIC</p>
                <p className="mt-1 text-base font-bold text-accent">PR-AUC</p>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="text-ink-muted">POLICY</p>
                <p className="mt-1 text-base font-bold text-amber-300">3-Tier</p>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3">
                <p className="text-ink-muted">ISOLATION</p>
                <p className="mt-1 text-base font-bold text-emerald-300">RBAC</p>
              </div>
            </div>
          </div>

          <div className="p-7 md:col-span-7 md:p-8">
            <h2 className="text-xl font-bold text-ink">Operator Sign In</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Authenticate to access your organization&apos;s live scoring and triage queue.
            </p>

            {error ? (
              <div className="mt-4 rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Work Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="investigator@finsec.io"
                  className="w-full rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                <LogIn className="h-4 w-4" />
                {loading ? 'Authenticating...' : 'Enter Operations Terminal'}
              </Button>
            </form>

            <div className="mt-6 flex items-center justify-between border-t border-line pt-5 text-sm">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-muted">
                <Lock className="h-3.5 w-3.5 text-accent" />
                JWT + Refresh Rotation
              </span>
              <Link to="/register" className="font-semibold text-violet-300 hover:text-violet-200">
                Provision organization →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
