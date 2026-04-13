import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { cn } from "@/lib/utils";

interface SidebarSkeletonProps {
  collapsed: boolean;
}

export function SidebarSkeleton({ collapsed }: SidebarSkeletonProps) {
  return (
    <div
      className={cn(
        "hidden h-full flex-col border-r bg-card md:flex",
        collapsed ? "w-16" : "w-64",
      )}
    >
      {collapsed ? (
        <>
          <div className="flex flex-col items-center px-2 pb-4 pt-8">
            <LoadingSkeleton className="h-10 w-10 rounded-full" />
          </div>
          <div className="flex-1 space-y-2 px-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <LoadingSkeleton
                key={index}
                className="h-11 w-full rounded-lg"
              />
            ))}
          </div>
          <div className="space-y-2 p-2">
            <LoadingSkeleton className="h-10 w-full rounded-lg" />
            <LoadingSkeleton className="h-10 w-full rounded-lg" />
          </div>
        </>
      ) : (
        <>
          <div className="px-4 pb-4 pt-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <LoadingSkeleton className="h-10 w-10 rounded-full" />
                <div className="space-y-2">
                  <LoadingSkeleton className="h-4 w-28" />
                  <LoadingSkeleton className="h-3 w-20 rounded-md" />
                </div>
              </div>
              <LoadingSkeleton className="h-8 w-8 rounded-full" />
            </div>
          </div>

          <div className="flex-1 space-y-2 px-3">
            {Array.from({ length: 7 }).map((_, index) => (
              <LoadingSkeleton
                key={index}
                className="h-10 w-full rounded-lg"
              />
            ))}
          </div>

          <div className="space-y-2 p-3">
            <div className="flex justify-end">
              <LoadingSkeleton className="h-8 w-8 rounded-full" />
            </div>
            <div className="space-y-2 border-t pt-3">
              <LoadingSkeleton className="h-10 w-full rounded-lg" />
              <LoadingSkeleton className="h-10 w-full rounded-lg" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
