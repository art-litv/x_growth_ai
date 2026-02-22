"use client";

import { useEffect, useState } from "react";
import { useIsMobile } from "@/hooks/use-is-mobile";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Smartphone } from "lucide-react";

const STORAGE_KEY = "mobile-welcome-shown";

export function MobileWelcomeDialog() {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isMobile && !localStorage.getItem(STORAGE_KEY)) {
      setOpen(true);
    }
  }, [isMobile]);

  const dismiss = () => {
    localStorage.setItem(STORAGE_KEY, "true");
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={dismiss}>
      <DialogContent
        showCloseButton={false}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <div className="flex justify-center mb-2">
            <Smartphone className="h-10 w-10 text-primary" />
          </div>
          <DialogTitle className="text-center">Mobile Mode</DialogTitle>
          <DialogDescription className="text-center">
            The mobile version is designed for engaging with posts. Access to
            other features - like posts scheduling and analytics, is only
            available on desktop
          </DialogDescription>
        </DialogHeader>
        <Button className="w-full" onClick={dismiss}>
          Got it
        </Button>
      </DialogContent>
    </Dialog>
  );
}
