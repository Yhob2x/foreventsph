import * as React from "react"
import { cn } from "cn"
import { LabelText } from '@/components/ui/label-text'
import { Label as LabelPrimitive } from "radix-ui"

function Label({
  className,
  children,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className
      )}
      {...props}
    >
      {typeof children === "string" ? <LabelText>{children}</LabelText> : children}
    </LabelPrimitive.Root>
  )
}

export { Label }
