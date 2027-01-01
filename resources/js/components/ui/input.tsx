import * as React from "react"
import { cn } from "cn"
import { controlClass } from '@/components/ui/field-class'

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(controlClass, 'py-1', className)}
      {...props}
    />
  )
}

export { Input }
