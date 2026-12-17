import { cn } from '@/lib/cn'

const BADGE_VARIANTS = {
  neutral: 'border-slate-700/80 bg-gradient-to-r from-slate-800 to-slate-900 text-slate-200',
  blue: 'border-violet-500/50 bg-gradient-to-r from-violet-600 to-indigo-600 text-white',
  emerald: 'border-emerald-500/50 bg-gradient-to-r from-emerald-600 to-teal-600 text-white',
  amber: 'border-amber-500/50 bg-gradient-to-r from-amber-600 to-orange-600 text-white',
  rose: 'border-rose-500/50 bg-gradient-to-r from-rose-600 to-red-700 text-white',
  navy: 'border-blue-500/50 bg-gradient-to-r from-blue-700 to-indigo-800 text-white',
}

export function Badge({ variant = 'neutral', className = '', children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono text-xs font-semibold tracking-wide',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral,
        className,
      )}
    >
      {children}
    </span>
  )
}
