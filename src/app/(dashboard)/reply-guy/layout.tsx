import { Suspense } from "react";
import { ReplyGuyTabs } from "@/components/reply-guy/reply-guy-tabs";
import { ReplyGuyProvider } from "@/components/reply-guy/reply-guy-context";
import { Loader2 } from "lucide-react";

export default function ReplyGuyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ReplyGuyProvider>
      <div className="p-6 space-y-6 max-w-3xl mx-auto">
        <ReplyGuyTabs />
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          }
        >
          {children}
        </Suspense>
      </div>
    </ReplyGuyProvider>
  );
}
