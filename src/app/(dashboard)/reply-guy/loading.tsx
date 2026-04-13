import { PageTransitionSkeleton } from "@/components/ui/page-transition-skeleton";

export default function Loading() {
  return (
    <div className="min-h-[calc(80vh-4rem)]">
      <PageTransitionSkeleton
        cardCount={2}
        className="mx-auto max-w-3xl"
        contentClassName="space-y-4"
      />
    </div>
  );
}
