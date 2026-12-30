import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative w-full rounded-lg border px-4 py-3 text-sm flex items-start gap-2.5",
  {
    variants: {
      variant: {
        default: "bg-card text-foreground border-border",
        warning: "bg-parchment-soft text-parchment-deep border-[#E2D5BC]",
        destructive: "bg-clay-soft text-clay-deep border-[#E7C6C2]",
        sage: "bg-sage-soft text-sage-deep border-[#CBDAC9]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div ref={ref} role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
));
Alert.displayName = "Alert";

export { Alert };
