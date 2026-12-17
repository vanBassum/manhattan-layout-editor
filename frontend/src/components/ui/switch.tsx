import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"

export function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "relative flex h-4.5 w-8 shrink-0 cursor-pointer items-center rounded-full bg-input px-0.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 data-checked:bg-primary data-disabled:cursor-default data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="size-3.5 rounded-full bg-white shadow-sm transition-transform data-checked:translate-x-3.5" />
    </SwitchPrimitive.Root>
  )
}
