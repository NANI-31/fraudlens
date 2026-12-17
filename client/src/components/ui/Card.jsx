import { cn } from '@/lib/cn'

export function Card({ className = '', children, ...props }) {
  return (
    <div
      className={cn(
        'rounded-lg border border-line bg-gradient-to-br from-surface via-surface to-canvas/95 p-5 shadow-md shadow-black/30',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({ className = '', children }) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', className)}>
      {children}
    </div>
  )
}

export function CardTitle({ className = '', children }) {
  return (
    <h2 className={cn('text-lg font-semibold tracking-tight text-ink', className)}>
      {children}
    </h2>
  )
}

export function CardDescription({ className = '', children }) {
  return <p className={cn('mt-0.5 text-sm text-ink-muted', className)}>{children}</p>
}
