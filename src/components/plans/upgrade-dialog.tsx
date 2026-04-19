"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Crown } from "lucide-react";
import { toast } from "sonner";
import type { PlanName } from "@/lib/plans/limits";
import { getPlanDisplayName } from "@/lib/plans/display";

import { Loader } from "@/components/ui/loader";

interface UpgradeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feature: string;
  requiredPlan?: PlanName;
}

export function UpgradeDialog({
  open,
  onOpenChange,
  feature,
  requiredPlan = "pro",
}: UpgradeDialogProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const planLabel = getPlanDisplayName(requiredPlan);

  async function handleUpgrade() {
    setLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: requiredPlan, interval: "monthly" }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.error(data.error || "Failed to start checkout");
      }
    } catch {
      toast.error("Failed to start checkout");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-amber-500" />
            <DialogTitle>Upgrade to {planLabel}</DialogTitle>
          </div>
          <DialogDescription>
            <span className="font-medium text-foreground">{feature}</span> is
            available on the {planLabel} plan and above.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-3 pt-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => router.push("/settings/billing")}
          >
            View Plans
          </Button>
          <Button className="flex-1" onClick={handleUpgrade} disabled={loading}>
            {loading ? (
              <Loader className="h-4 w-4 mr-2" />
            ) : (
              <Crown className="h-4 w-4 mr-2" />
            )}
            Upgrade Now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
