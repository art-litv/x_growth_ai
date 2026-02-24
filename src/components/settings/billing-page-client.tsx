"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Check,
  ExternalLink,
  Loader2,
  CreditCard,
  HelpCircle,
  Info,
  XCircle,
  ArrowRight,
  BarChart3,
  Zap,
  Crown,
  Rocket,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { type PlanName, PLAN_LIMITS } from "@/lib/plans/limits";

interface BillingPageClientProps {
  plan: PlanName;
  subscriptionStatus: string;
  subscriptionPeriodEnd: string | null;
  monthlyPostCount: number;
  usage: {
    authors: number;
    communities: number;
    topics: number;
    postsThisMonth: number;
  };
}

const PLAN_DISPLAY: Record<
  string,
  {
    name: string;
    price: number;
    description: string;
    icon: React.ReactNode;
  }
> = {
  open_beta: {
    name: "Open Beta",
    price: 0,
    description: "Full access during the open beta period.",
    icon: <Zap className="h-5 w-5" />,
  },
  basic: {
    name: "Basic",
    price: 29,
    description: "For aspiring creators just starting their journey.",
    icon: <Zap className="h-5 w-5" />,
  },
  pro: {
    name: "Pro",
    price: 79,
    description: "For serious creators scaling their influence.",
    icon: <Crown className="h-5 w-5" />,
  },
  max: {
    name: "Max",
    price: 199,
    description: "For power users, teams, and agencies at scale.",
    icon: <Rocket className="h-5 w-5" />,
  },
};

const PLAN_FEATURES: Record<string, string[]> = {
  open_beta: [
    "Up to 30 tracked accounts",
    "Up to 10 communities",
    "Up to 10 topics",
    "Up to 300 posts / month",
    "AI-generated images",
    "Autoposting",
    "Multiple content sources",
    "All features unlocked",
  ],
  basic: [
    "Up to 10 tracked accounts",
    "1 AI re-generation per reply",
    "1 content source",
    "Twitter list support",
    "Up to 5 communities",
    "Up to 60 posts / month",
    "Up to 3 topics",
  ],
  pro: [
    "Up to 30 tracked accounts",
    "Up to 3 AI re-gens per reply",
    "Force refresh post queue",
    "Respond to all posts",
    "Post notifications",
    "Multiple content sources",
    "Up to 10 communities",
    "Up to 300 posts / month",
    "AI-generated images",
    "Up to 3 AI re-gens per post",
    "Up to 10 topics",
    "Autoposting",
    "AI Dashboard Insights",
  ],
  max: [
    "Up to 100 tracked accounts",
    "Up to 20 communities",
    "Up to 1,000 posts / month",
    "Up to 20 topics",
    "Business documentation upload",
    "All Pro features",
  ],
};

export function BillingPageClient({
  plan,
  subscriptionStatus,
  subscriptionPeriodEnd,
  monthlyPostCount: _monthlyPostCount,
  usage,
}: BillingPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loadingPortal, setLoadingPortal] = useState(false);

  const success = searchParams.get("success");
  const canceled = searchParams.get("canceled");

  useEffect(() => {
    if (success === "true") {
      toast.success("Subscription activated! Welcome to your new plan.");
      router.replace("/settings/billing");
    } else if (canceled === "true") {
      toast.info("Checkout canceled. No changes were made.");
      router.replace("/settings/billing");
    }
  }, [success, canceled, router]);

  const limits = PLAN_LIMITS[plan] ?? PLAN_LIMITS.open_beta;
  const currentDisplay = PLAN_DISPLAY[plan] ?? PLAN_DISPLAY.open_beta;
  const currentFeatures = PLAN_FEATURES[plan] ?? PLAN_FEATURES.open_beta;

  async function handleManageBilling() {
    setLoadingPortal(true);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.error(data.error || "Failed to open billing portal");
      }
    } catch {
      toast.error("Failed to open billing portal");
    } finally {
      setLoadingPortal(false);
    }
  }

  // Posts usage for main meter
  const postsPercentage =
    limits.maxPostsPerMonth > 0
      ? Math.min((usage.postsThisMonth / limits.maxPostsPerMonth) * 100, 100)
      : 0;

  // Days until reset (end of month)
  const now = new Date();
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const daysUntilReset = Math.ceil(
    (endOfMonth.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
  );

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Billing & Subscription
        </h1>
        <p className="text-muted-foreground mt-1">
          Manage your plan, billing details, and usage.
        </p>
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
        {/* ===== LEFT COLUMN ===== */}
        <div className="space-y-6">
          {/* Current Plan Card */}
          <Card>
            <CardContent className="px-6 space-y-5">
              {/* Top row: plan info (left) ↔ actions (right, centered) */}
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-2">
                  {subscriptionStatus === "canceled" ? (
                    <Badge
                      variant="outline"
                      className="text-xs text-destructive border-destructive/30"
                    >
                      Canceled
                    </Badge>
                  ) : (
                    <Badge className="bg-green-500/15 text-green-600 dark:text-green-400 border-green-500/30 text-xs">
                      Active
                    </Badge>
                  )}
                  <div className="flex items-end gap-2">
                    <div className="flex items-center gap-2.5">
                      {currentDisplay.icon}
                      <h2 className="text-2xl font-bold tracking-tight">
                        {currentDisplay.name}
                      </h2>
                    </div>
                    <span className="text-sm text-muted-foreground pb-[2px]">
                      Plan
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {currentDisplay.description}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <Button
                    className="cursor-pointer"
                    onClick={() => router.push("/pricing")}
                  >
                    Change Plan
                    <ArrowRight className="h-4 w-4 ml-1.5" />
                  </Button>
                  {plan !== "basic" && plan !== "open_beta" && (
                    <button
                      onClick={handleManageBilling}
                      className="text-sm text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                    >
                      Manage billing
                    </button>
                  )}
                </div>
              </div>

              {/* Info rows */}
              {subscriptionPeriodEnd && subscriptionStatus !== "canceled" && (
                <div className="border-t border-border pt-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      Next billing date
                    </span>
                    <span className="font-medium">
                      {new Date(subscriptionPeriodEnd).toLocaleDateString(
                        "en-US",
                        {
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        },
                      )}
                    </span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Usage Card */}
          <Card>
            <CardContent className="px-6 pt-1 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <BarChart3 className="h-5 w-5 text-muted-foreground" />
                  <h3 className="font-semibold">Usage</h3>
                </div>
                <Badge
                  variant="outline"
                  className="text-xs text-muted-foreground"
                >
                  Resets in {daysUntilReset} days
                </Badge>
              </div>

              {/* Main progress bar — posts */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    Posts this month
                  </span>
                  <span className="font-medium">
                    <span
                      className={cn(
                        postsPercentage >= 100
                          ? "text-destructive"
                          : postsPercentage >= 80
                            ? "text-amber-500"
                            : "",
                      )}
                    >
                      {usage.postsThisMonth}
                    </span>
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      / {limits.maxPostsPerMonth}
                    </span>
                  </span>
                </div>
                <div className="h-2.5 bg-secondary rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      postsPercentage >= 100
                        ? "bg-destructive"
                        : postsPercentage >= 80
                          ? "bg-amber-500"
                          : "bg-primary",
                    )}
                    style={{ width: `${Math.max(postsPercentage, 1)}%` }}
                  />
                </div>
                {postsPercentage >= 80 && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <Info className="h-4 w-4" />
                    {postsPercentage >= 100
                      ? "You've reached your monthly post limit."
                      : `${Math.round(postsPercentage)}% of your monthly posts used.`}
                  </p>
                )}
              </div>

              {/* Individual meters */}
              <div className="grid grid-cols-3 gap-5 pt-4 border-t border-border">
                <MiniMeter
                  label="Authors"
                  current={usage.authors}
                  max={limits.maxAuthors}
                />
                <MiniMeter
                  label="Communities"
                  current={usage.communities}
                  max={limits.maxCommunities}
                />
                <MiniMeter
                  label="Topics"
                  current={usage.topics}
                  max={limits.maxTopics}
                />
              </div>
            </CardContent>
          </Card>

          {/* Cancel subscription */}
          {plan !== "basic" && plan !== "open_beta" && subscriptionStatus !== "canceled" && (
            <div className="flex justify-center pt-2">
              <button
                onClick={handleManageBilling}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                disabled={loadingPortal}
              >
                {loadingPortal ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                Cancel Subscription
              </button>
            </div>
          )}
        </div>

        {/* ===== RIGHT COLUMN ===== */}
        <div className="space-y-6">
          {/* Your Plan Features */}
          <Card>
            <CardContent className="px-5 pt-1 space-y-3">
              <h3 className="font-semibold">Plan Features</h3>
              <ul className="space-y-2.5">
                {currentFeatures.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2.5 text-sm"
                  >
                    <span className="flex items-center justify-center h-5 w-5 rounded-full bg-primary/15 shrink-0 mt-0.5">
                      <Check className="h-3 w-3 text-primary" />
                    </span>
                    <span className="text-muted-foreground">{feature}</span>
                  </li>
                ))}
              </ul>
              <Button
                variant="outline"
                className="w-full cursor-pointer mt-1"
                onClick={() => router.push("/pricing")}
              >
                Compare All Plans
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </CardContent>
          </Card>

          {/* Payment Method */}
          <Card>
            <CardContent className="px-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Payment Method</h3>
                {plan !== "basic" && plan !== "open_beta" && (
                  <button
                    onClick={handleManageBilling}
                    className="text-sm text-primary hover:underline cursor-pointer"
                  >
                    Update
                  </button>
                )}
              </div>
              {plan !== "basic" && plan !== "open_beta" ? (
                <div className="flex items-center gap-3">
                  <div className="rounded-lg border bg-muted/50 p-2">
                    <CreditCard className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Managed via Stripe</p>
                    <p className="text-sm text-muted-foreground">
                      Click &quot;Update&quot; to manage payment methods
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="rounded-lg border border-dashed bg-muted/20 p-2">
                    <CreditCard className="h-4 w-4 text-muted-foreground/50" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    No payment method on file.{" "}
                    <button
                      onClick={() => router.push("/pricing")}
                      className="text-primary hover:underline cursor-pointer"
                    >
                      Subscribe to add one
                    </button>
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Help Card */}
          <Card className="border-dashed">
            <CardContent className="px-5 pt-1 flex items-start gap-3">
              <div className="rounded-full bg-muted p-2 shrink-0">
                <HelpCircle className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <div>
                  <p className="font-medium">Need help?</p>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Manage invoices, update payment info, or resolve billing
                    issues through the Stripe portal.
                  </p>
                </div>
                <Button
                  variant="outline"
                  className="cursor-pointer"
                  onClick={handleManageBilling}
                  disabled={loadingPortal}
                >
                  {loadingPortal ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  ) : (
                    <ExternalLink className="h-4 w-4 mr-1.5" />
                  )}
                  Billing Portal
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center text-sm text-muted-foreground pt-4 border-t border-border">
        <p>
          Secure payments powered by Stripe. Your data is encrypted and secure.
        </p>
      </div>
    </div>
  );
}

function MiniMeter({
  label,
  current,
  max,
}: {
  label: string;
  current: number;
  max: number;
}) {
  const percentage = max > 0 ? Math.min((current / max) * 100, 100) : 0;
  const isNearLimit = percentage >= 80;
  const isAtLimit = percentage >= 100;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
      <div className="text-sm font-semibold">
        <span
          className={cn(
            isAtLimit
              ? "text-destructive"
              : isNearLimit
                ? "text-amber-500"
                : "",
          )}
        >
          {current}
        </span>
        <span className="text-muted-foreground font-normal"> / {max}</span>
      </div>
      <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            isAtLimit
              ? "bg-destructive"
              : isNearLimit
                ? "bg-amber-500"
                : "bg-primary",
          )}
          style={{ width: `${Math.max(percentage, 2)}%` }}
        />
      </div>
    </div>
  );
}
