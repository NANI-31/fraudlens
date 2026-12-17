import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useMemo, useState } from 'react'
import { useDispatch } from 'react-redux'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import {
  Activity,
  ArrowLeftRight,
  Building2,
  ClipboardList,
  Command,
  FileUp,
  LayoutDashboard,
  LogOut,
  Menu,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react'
import { WarmupBanner } from '@/components/common/WarmupBanner'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/cn'
import { logoutUser } from '@/store/slices/authSlice'

const NAV_GROUPS = [
  {
    label: 'Operations',
    items: [
      { to: '/dashboard', label: 'Risk Overview', icon: LayoutDashboard },
      { to: '/transactions', label: 'Transactions Studio', icon: ArrowLeftRight },
      { to: '/queue', label: 'Investigation Queue', icon: ShieldAlert },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/segments', label: 'Segments & Anomalies', icon: Radar },
      { to: '/models', label: 'Models & Cost Policy', icon: SlidersHorizontal },
      {
        to: '/audit',
        label: 'Audit Logs',
        icon: ClipboardList,
        roles: ['admin', 'investigator'],
      },
    ],
  },
]

const PALETTE_ACTIONS = [
  { to: '/dashboard', label: 'Go to Risk Overview', hint: 'KPIs & Exposure', icon: LayoutDashboard },
  { to: '/transactions', label: 'Open Transaction Ledger', hint: 'Filter & Inspect', icon: ArrowLeftRight },
  { to: '/transactions?tab=scorer', label: 'Launch Live Risk Scorer', hint: '<50ms ML Score', icon: Zap },
  { to: '/transactions?tab=upload', label: 'Batch CSV Upload', hint: 'Async Scoring', icon: FileUp },
  { to: '/queue', label: 'Open Investigation Queue', hint: 'Triage Alerts', icon: ShieldAlert },
  { to: '/segments', label: 'Segments & Anomalies', hint: 'K-Means & IsoForest', icon: Radar },
  { to: '/models', label: 'Models & Cost Policy', hint: 'PR-AUC & PSI Drift', icon: SlidersHorizontal },
  {
    to: '/audit',
    label: 'Governance Audit Logs',
    hint: 'Immutable Events',
    icon: ClipboardList,
    roles: ['admin', 'investigator'],
  },
]

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, organization } = useAuth()

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const allNavItems = useMemo(
    () =>
      NAV_GROUPS.flatMap((g) => g.items).filter(
        (item) => !item.roles || item.roles.includes(user?.role),
      ),
    [user?.role],
  )

  const filteredPalette = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase()
    return PALETTE_ACTIONS.filter((item) => {
      if (item.roles && !item.roles.includes(user?.role)) return false
      if (!q) return true
      return item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q)
    })
  }, [paletteQuery, user?.role])

  const activeRoute =
    allNavItems.find((item) => location.pathname.startsWith(item.to))?.label || 'Risk Operations'

  const handleLogout = async () => {
    await dispatch(logoutUser())
    navigate('/login', { replace: true })
  }

  const renderSidebarNav = (onSelect) => (
    <div className="flex h-full flex-col justify-between bg-gradient-to-b from-surface via-[#0a0f1d] to-canvas">
      <div className="space-y-6 px-3.5 py-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.roles || item.roles.includes(user?.role),
          )
          if (visibleItems.length === 0) return null
          return (
            <div key={group.label}>
              <p className="mb-2 px-3 font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                {group.label}
              </p>
              <nav className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onSelect}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-md border-l-2 px-3 py-2.5 text-sm font-medium transition',
                          isActive
                            ? 'border-violet-500 bg-gradient-to-r from-violet-600/30 via-indigo-600/20 to-transparent text-white'
                            : 'border-transparent text-ink-muted hover:bg-elevated hover:text-ink',
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  )
                })}
              </nav>
            </div>
          )
        })}
      </div>

      <div className="space-y-2.5 border-t border-line p-4">
        <div className="rounded-md border border-line bg-gradient-to-br from-elevated/80 to-canvas px-3 py-2.5">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="truncate font-medium text-ink">
              {organization?.name || 'Organization'}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            {organization?.active_model_version || 'fraudlens_bundle_v1'}
          </p>
        </div>
        <div className="flex items-center justify-between px-1 text-xs text-ink-muted">
          <span className="truncate font-medium text-ink">{user?.name || 'Operator'}</span>
          <span className="font-mono uppercase text-violet-300">{user?.role || 'analyst'}</span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-canvas text-ink">
      {/* Slim 52px SOC Command Strip — locked above scroll region */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-line bg-gradient-to-r from-canvas via-surface to-[#11192e] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-line bg-elevated text-ink-muted hover:text-ink lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <NavLink to="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-violet-600 to-blue-700 text-white shadow-sm">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="font-mono text-sm font-bold tracking-tight text-ink">
              FRAUDLENS<span className="text-accent">.SOC</span>
            </span>
          </NavLink>

          <span className="hidden text-line sm:inline">/</span>
          <span className="hidden truncate font-mono text-xs font-medium text-ink-muted sm:inline">
            {activeRoute}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setPaletteQuery('')
            setPaletteOpen(true)
          }}
          className="hidden cursor-pointer items-center gap-3 rounded-md border border-line bg-canvas px-3.5 py-1.5 text-sm text-ink-muted transition hover:border-violet-500/50 hover:text-ink md:flex"
        >
          <Search className="h-3.5 w-3.5 text-accent" />
          <span>Jump to view or scorer...</span>
          <kbd className="inline-flex items-center gap-0.5 rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink-muted">
            <Command className="h-3 w-3" />K
          </kbd>
        </button>

        <div className="flex shrink-0 items-center gap-2.5">
          <div className="hidden items-center gap-2 rounded-md border border-line bg-canvas px-3 py-1.5 font-mono text-xs xl:flex">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-ink-muted">
              REV {organization?.review_threshold ?? 0.15} · BLK{' '}
              {organization?.block_threshold ?? 0.3}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-gradient-to-r from-rose-700 to-rose-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:from-rose-600 hover:to-rose-500"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <WarmupBanner />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Expanded 240px Sidebar with Side-by-Side Icon + Text */}
        <aside className="hidden w-60 shrink-0 border-r border-line bg-surface lg:block">
          {renderSidebarNav(undefined)}
        </aside>

        {/* Scrollable Workspace Content */}
        <div className="custom-scrollbar stable-scrollbar relative flex-1 overflow-y-auto overflow-x-hidden bg-gradient-to-br from-canvas via-[#090f1d] to-canvas">
          <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-64 flex-col border-r border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <span className="font-mono text-sm font-bold text-ink">
                FRAUDLENS<span className="text-accent">.SOC</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="cursor-pointer rounded p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderSidebarNav(() => setMobileOpen(false))}</div>
          </aside>
        </div>
      ) : null}

      {/* Ctrl+K Quick Jump Command Palette */}
      <Dialog.Root open={paletteOpen} onOpenChange={setPaletteOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs" />
          <Dialog.Content className="fixed top-[18%] left-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 overflow-hidden rounded-lg border border-line bg-surface shadow-2xl">
            <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
            <Dialog.Description className="sr-only">
              Quickly navigate between FraudLens views and risk tools.
            </Dialog.Description>
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3.5">
              <Search className="h-4 w-4 text-accent" />
              <input
                autoFocus
                type="text"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Type a destination (e.g., Queue, Scorer, Drift)..."
                className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
              />
            </div>
            <div className="custom-scrollbar max-h-72 space-y-1 overflow-y-auto p-2">
              {filteredPalette.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => {
                      setPaletteOpen(false)
                      navigate(item.to)
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2.5 text-left text-sm text-ink transition hover:bg-violet-500/15 hover:text-violet-200"
                  >
                    <span className="flex items-center gap-2.5 font-medium">
                      <Icon className="h-4 w-4 text-accent" />
                      {item.label}
                    </span>
                    <span className="font-mono text-xs text-ink-muted">{item.hint}</span>
                  </button>
                )
              })}
              {filteredPalette.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-muted">No matching commands.</p>
              ) : null}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
