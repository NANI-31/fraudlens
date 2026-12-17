import { Loader2 } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'

const LoginPage = lazy(() => import('@/pages/LoginPage'))
const RegisterOrgPage = lazy(() => import('@/pages/RegisterOrgPage'))
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const TransactionsPage = lazy(() => import('@/pages/TransactionsPage'))
const InvestigationQueuePage = lazy(() => import('@/pages/InvestigationQueuePage'))
const SegmentsAnomaliesPage = lazy(() => import('@/pages/SegmentsAnomaliesPage'))
const ModelsWorkbenchPage = lazy(() => import('@/pages/ModelsWorkbenchPage'))
const AuditLogsPage = lazy(() => import('@/pages/AuditLogsPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))

function PageFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center text-sm text-ink-muted">
      <Loader2 className="mr-2 h-4 w-4 animate-spin text-accent" />
      Loading FraudLens view...
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterOrgPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/queue" element={<InvestigationQueuePage />} />
            <Route path="/segments" element={<SegmentsAnomaliesPage />} />
            <Route path="/models" element={<ModelsWorkbenchPage />} />
            <Route path="/audit" element={<AuditLogsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}
