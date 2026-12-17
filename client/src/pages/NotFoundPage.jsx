import { Link } from 'react-router'
import { FileQuestion } from 'lucide-react'
import { Button } from '@/components/ui/Button'

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-md border border-line bg-surface text-accent">
        <FileQuestion className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-bold text-ink">Route Not Found</h1>
      <p className="mt-1.5 text-sm text-ink-muted">
        The requested FraudLens view does not exist.
      </p>
      <Link to="/dashboard" className="mt-5">
        <Button>Return to Command Center</Button>
      </Link>
    </div>
  )
}
