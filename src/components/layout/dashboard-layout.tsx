import { Sidebar } from "./sidebar";
import { FeedbackWidget } from "@/components/feedback-widget";
import { MobileReplyGuyRedirect } from "./mobile-reply-guy-redirect";
import { MobileWelcomeDialog } from "./mobile-welcome-dialog";
import { TimezoneAutoSync } from "@/components/timezone-auto-sync";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <div className="flex h-screen bg-background">
      <TimezoneAutoSync />
      <MobileReplyGuyRedirect />
      <MobileWelcomeDialog />
      <Sidebar />
      <main className="flex-1 overflow-auto">{children}</main>
      <div className="hidden md:block"><FeedbackWidget /></div>
    </div>
  );
}
