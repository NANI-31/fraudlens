import { Component } from 'react'
import { Button } from '@/components/ui/Button'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
          <div className="w-full max-w-md rounded-lg border border-rose-500/40 bg-surface p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-ink">Terminal Render Fault</h2>
            <p className="mt-2 text-sm text-ink-muted">{this.state.message}</p>
            <Button className="mt-4" onClick={() => window.location.reload()}>
              Reload Console
            </Button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
