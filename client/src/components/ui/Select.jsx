import * as RadixSelect from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

const EMPTY_SENTINEL = '__empty__'

export function Select({
  value,
  onValueChange,
  options,
  placeholder = 'Select option...',
  className = '',
  disabled = false,
  ariaLabel,
}) {
  const internalValue = value === '' ? EMPTY_SENTINEL : value

  const handleChange = (nextVal) => {
    onValueChange?.(nextVal === EMPTY_SENTINEL ? '' : nextVal)
  }

  return (
    <div className="relative w-full">
      <RadixSelect.Root value={internalValue} onValueChange={handleChange} disabled={disabled}>
      <RadixSelect.Trigger
        aria-label={ariaLabel || placeholder}
        className={cn(
          'inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink transition hover:border-violet-500/50 focus:border-accent focus:outline-none focus:ring-2 focus:ring-violet-500/25 disabled:cursor-not-allowed disabled:opacity-60',
          className,
        )}
      >
        <RadixSelect.Value placeholder={placeholder} />
        <RadixSelect.Icon className="shrink-0 text-ink-muted">
          <ChevronDown className="h-4 w-4" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>

      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-64 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border border-line bg-elevated p-1 text-sm text-ink shadow-2xl"
        >
          <RadixSelect.Viewport className="custom-scrollbar space-y-0.5">
            {options.map((opt) => {
              const itemVal = opt.value === '' ? EMPTY_SENTINEL : opt.value
              return (
                <RadixSelect.Item
                  key={itemVal}
                  value={itemVal}
                  className="relative flex cursor-pointer select-none items-center justify-between rounded-sm px-2.5 py-2 text-sm text-ink outline-none data-[highlighted]:bg-violet-500/15 data-[highlighted]:text-violet-300 data-[state=checked]:font-semibold"
                >
                  <RadixSelect.ItemText>{opt.label}</RadixSelect.ItemText>
                  <RadixSelect.ItemIndicator className="ml-2 text-accent">
                    <Check className="h-4 w-4" />
                  </RadixSelect.ItemIndicator>
                </RadixSelect.Item>
              )
            })}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
    </div>
  )
}
