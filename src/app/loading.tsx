import { PageTransitionSkeleton } from "@/components/ui/page-transition-skeleton";

export default function Loading() {
  return (
    <div className="min-h-screen">
      <PageTransitionSkeleton />
    </div>
  );
}
