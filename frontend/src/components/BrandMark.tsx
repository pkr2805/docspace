import { Leaf } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none caret-transparent", className)}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <Leaf className="h-4 w-4 text-[#A7C9AF]" strokeWidth={2.2} />
      </span>
      <div className="flex flex-col leading-none">
        <span className="font-semibold tracking-tight text-foreground text-sm">
          Ajaia Docs
        </span>
        {!compact && (
          <span className="text-[11px] text-muted-foreground mt-0.5">
            Collaborative workspace
          </span>
        )}
      </div>
    </div>
  );
}
