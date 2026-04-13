import { PageTransitionSkeleton } from "@/components/ui/page-transition-skeleton";

export default function Loading() {
  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <PageTransitionSkeleton />
    </div>
  );
}
