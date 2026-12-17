import * as RadixTooltip from '@radix-ui/react-tooltip'

export function TooltipProvider({ children }) {
  return <RadixTooltip.Provider delayDuration={150}>{children}</RadixTooltip.Provider>
}

export function Tooltip({ content, side = 'right', children }) {
  if (!content) return children
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content
          side={side}
          sideOffset={8}
          className="z-50 max-w-xs rounded-md border border-line bg-elevated px-2.5 py-1.5 text-xs font-medium text-ink shadow-xl"
        >
          {content}
          <RadixTooltip.Arrow className="fill-elevated" />
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  )
}
