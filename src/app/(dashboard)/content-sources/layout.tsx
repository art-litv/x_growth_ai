import { Suspense } from "react";
import { ContentSourcesTabs } from "@/components/content-sources/content-sources-tabs";
import { ThemeLogo } from "@/components/ui/theme-logo";

function TabLoading() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-spin">
          <ThemeLogo iconOnly width={512} height={128} />
        </div>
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
