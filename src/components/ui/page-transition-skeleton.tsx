import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { cn } from "@/lib/utils";

interface PageTransitionSkeletonProps {
  cardCount?: 2 | 3;
  className?: string;
  contentClassName?: string;
  showAction?: boolean;
}

export function PageTransitionSkeleton({
  cardCount = 3,
  className,
  contentClassName,
  showAction = true,
}: PageTransitionSkeletonProps) {
  return (
    <div className={cn("space-y-4 p-6", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <LoadingSkeleton className="h-8 w-40" />
          <LoadingSkeleton className="h-4 w-72 max-w-full" />
        </div>
        {showAction && (
          <LoadingSkeleton className="h-10 w-28 rounded-full sm:shrink-0" />
        )}
      </div>

      <div
        className={cn(
          "grid gap-4",
          cardCount === 2 ? "md:grid-cols-2" : "md:grid-cols-3",
        )}
      >
        {Array.from({ length: cardCount }).map((_, index) => (
          <Card key={index} className="gap-4 py-5">
            <CardHeader className="gap-3 px-5 pb-0">
              <LoadingSkeleton className="h-4 w-24" />
              <LoadingSkeleton className="h-8 w-20" />
            </CardHeader>
            <CardContent className="px-5 pt-0">
              <LoadingSkeleton className="h-16 w-full rounded-2xl" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="py-5">
        <CardHeader className="gap-3 px-5 pb-0">
          <LoadingSkeleton className="h-5 w-32" />
          <LoadingSkeleton className="h-4 w-56 max-w-full" />
        </CardHeader>
        <CardContent className={cn("space-y-3 px-5 pt-0", contentClassName)}>
          <LoadingSkeleton className="h-12 w-full rounded-2xl" />
          <LoadingSkeleton className="h-12 w-full rounded-2xl" />
          <LoadingSkeleton className="h-12 w-4/5 rounded-2xl" />
        </CardContent>
      </Card>
    </div>
  );
}
