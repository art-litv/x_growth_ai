"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useIsMobile } from "@/hooks/use-is-mobile";

export function MobileReplyGuyRedirect() {
  const isMobile = useIsMobile();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (
      isMobile &&
      !pathname.startsWith("/reply-guy") &&
      !pathname.startsWith("/login") &&
      !pathname.startsWith("/signup") &&
      !pathname.startsWith("/onboarding")
    ) {
      router.replace("/reply-guy/new-posts");
    }
  }, [isMobile, pathname, router]);

  return null;
}
