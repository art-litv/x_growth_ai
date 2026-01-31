import { Suspense } from "react";
import { ContentSourcesTabs } from "@/components/content-sources/content-sources-tabs";
import Image from "next/image";

function TabLoading() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-fade-in-down">
          <Image src="/logo.svg" alt="Loading" width={128} height={128} />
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
