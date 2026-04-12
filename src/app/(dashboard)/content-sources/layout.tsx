import { Suspense } from "react";
import { ContentSourcesTabs } from "@/components/content-sources/content-sources-tabs";
import { OrbitLoader } from "@/components/ui/orbit-loader";

function TabLoading() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="flex flex-col items-center gap-4">
        <OrbitLoader className="h-16 w-16 text-primary" />
      </div>
    </div>
  );
}

export default function ContentSourcesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="p-6 space-y-6">
      <ContentSourcesTabs />
      <Suspense fallback={<TabLoading />}>{children}</Suspense>
    </div>
  );
}
