import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { Link, Navigate, useNavigate } from 'react-router'
import { Building2, CheckCircle2, ShieldCheck, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/hooks/useAuth'
import { clearAuthError, registerOrg } from '@/store/slices/authSlice'

export default function RegisterOrgPage() {
  const [name, setName] = useState('')
  const [organizationName, setOrganizationName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [seedDemo, setSeedDemo] = useState(true)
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
    const action = await dispatch(
      registerOrg({
        name,
        organization_name: organizationName,
        email,
        password,
        seed_demo: seedDemo,
      }),
    )
    if (registerOrg.fulfilled.match(action)) {
      navigate('/dashboard', { replace: true })
    }
  }

  return (
    <div className="soc-grid-bg flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface/90 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-violet-600 to-blue-700 text-white shadow-sm">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="font-mono text-base font-bold tracking-tight text-ink">
              FRAUDLENS<span className="text-accent">.SOC</span>
            </span>
          </div>
          <Link to="/login" className="font-mono text-xs font-semibold text-violet-300 hover:text-violet-200">
            Existing operator? Sign in →
          </Link>
        </div>

        <div className="grid overflow-hidden rounded-lg border border-line bg-surface shadow-2xl md:grid-cols-12">
          <div className="border-b border-line bg-gradient-to-br from-elevated/90 via-surface to-canvas p-7 md:col-span-5 md:border-r md:border-b-0">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
              Tenant Provisioning
            </p>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink">
              Deploy your isolated FraudLens workspace.
            </h1>
            <ul className="mt-6 space-y-3 text-sm text-ink-muted">
              {[
                'Strict organizationId isolation across all 11 MongoDB collections',
                'Pre-loaded calibrated LogReg, RandomForest, IsolationForest & KMeans bundle',
                'Optional 240 seeded temporal transactions + prioritized alerts',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-7 md:col-span-7 md:p-8">
            <h2 className="text-xl font-bold text-ink">Create Organization</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Create your admin account and initialize risk thresholds.
            </p>

            {error ? (
              <div className="mt-4 rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="reg-org" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Organization Name
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-ink-muted" />
                  <input
                    id="reg-org"
                    type="text"
                    required
                    minLength={2}
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="Acme Payments Ltd."
                    className="w-full rounded-md border border-line bg-canvas py-2.5 pr-3.5 pl-9 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-name" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Admin Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Siva Kumar"
                  className="w-full rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-muted">
                    Work Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@acmepay.io"
                    className="w-full rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>

                <div>
                  <label htmlFor="reg-password" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-muted">
                    Password (min 8)
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-md border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-line bg-canvas p-3 text-sm">
                <input
                  type="checkbox"
                  checked={seedDemo}
                  onChange={(e) => setSeedDemo(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-line bg-elevated text-accent accent-violet-500"
                />
                <span>
                  <span className="font-medium text-ink">Seed 240 demo transactions &amp; alerts</span>
                  <span className="block text-xs text-ink-muted">
                    Pre-populate ledger, K-Means segments, and open investigation queue items.
                  </span>
                </span>
              </label>

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                <UserPlus className="h-4 w-4" />
                {loading ? 'Provisioning Tenant...' : 'Create Operations Workspace'}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
