import { cn } from '@/lib/cn'

const VARIANT_CLASSES = {
  primary:
    'bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 text-white font-semibold shadow-md shadow-violet-950/40 hover:from-violet-500 hover:via-purple-500 hover:to-indigo-500 focus-visible:ring-violet-400/40',
  secondary:
    'bg-gradient-to-r from-blue-800 via-blue-700 to-indigo-700 text-white font-medium shadow-sm shadow-blue-950/40 hover:from-blue-700 hover:via-blue-600 hover:to-indigo-600 focus-visible:ring-blue-400/40',
  danger:
    'bg-gradient-to-r from-rose-600 to-pink-700 text-white font-medium shadow-sm shadow-rose-950/40 hover:from-rose-500 hover:to-pink-600 focus-visible:ring-rose-500/40',
  ghost: 'text-ink-muted hover:bg-elevated hover:text-ink',
}

const SIZE_CLASSES = {
  xs: 'h-8 px-3 text-xs',
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-base',
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-2 rounded-md font-medium transition focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
