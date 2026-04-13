import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function LoadingSkeleton({
  className,
  ...props
}: React.ComponentProps<typeof Skeleton>) {
  return (
    <Skeleton
      className={cn(
        "rounded-xl border border-border/40 bg-muted/70 [animation-duration:1.4s]",
        className,
      )}
      {...props}
    />
  );
}

export { LoadingSkeleton };
