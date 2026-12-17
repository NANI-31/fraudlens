import { Inbox } from 'lucide-react'

export function EmptyState({ icon = Inbox, title, description, action = null }) {
  const Icon = icon
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-canvas/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-line bg-elevated text-accent">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description ? <p className="mt-1 max-w-md text-sm text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
