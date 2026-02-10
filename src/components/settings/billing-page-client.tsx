"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/ui/page-title";
import { toast } from "sonner";
import {
  Check,
  Crown,
  Zap,
  Building2,
  ExternalLink,
  Loader2,
} from "lucide-react";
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
  PlanName,
  {
    name: string;
    price: number;
    annualPrice: number;
    icon: React.ReactNode;
    color: string;
    description: string;
  }
> = {
  basic: {
    name: "Basic",
    price: 29,
    annualPrice: 23,
    icon: <Zap className="h-5 w-5" />,
    color: "text-blue-500",
    description: "Get started with Reply Guy and Content Machine essentials",
  },
  premium: {
    name: "Premium",
    price: 79,
    annualPrice: 63,
    icon: <Crown className="h-5 w-5" />,
    color: "text-amber-500",
    description: "Unlock full power with AI images, autoposting & more",
  },
  enterprise: {
    name: "Enterprise",
    price: 199,
    annualPrice: 159,
    icon: <Building2 className="h-5 w-5" />,
    color: "text-purple-500",
    description: "Maximum scale with business docs and 100 accounts",
  },
};

const PLAN_FEATURES: Record<PlanName, string[]> = {
  basic: [
    "Reply Guy with up to 10 accounts",
    "60 posts per month",
    "1 content source",
    "Twitter list support",
    "Email notifications",
    "Post scheduling",
  ],
  premium: [
    "Everything in Basic, plus:",
    "Up to 30 accounts",
    "300 posts per month",
    "AI-generated images",
    "Re-generate posts & replies (3x)",
    "Force refresh post queue",
    "Respond to ALL posts of accounts",
    "Autoposting",
    "AI Dashboard Insights",
    "Multiple content sources",
  ],
  enterprise: [
    "Everything in Premium, plus:",
    "Up to 100 accounts",
    "1,000 posts per month",
    "Business documentation upload",
    "Priority support",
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
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [interval, setInterval] = useState<"monthly" | "annual">("monthly");

  // monthlyPostCount is passed for potential future use (e.g. accurate server-side count)
  // Currently we use usage.postsThisMonth from the DB query instead

  // Show toast on return from Stripe
  const success = searchParams.get("success");
  const canceled = searchParams.get("canceled");

  if (success === "true") {
    toast.success("Subscription activated! Welcome to your new plan.");
    router.replace("/settings/billing");
  } else if (canceled === "true") {
    toast.info("Checkout canceled. No changes were made.");
    router.replace("/settings/billing");
  }

  const limits = PLAN_LIMITS[plan];

  async function handleSubscribe(targetPlan: PlanName) {
    if (targetPlan === plan) return;
    setLoadingPlan(targetPlan);

    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: targetPlan, interval }),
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
      setLoadingPlan(null);
    }
  }

  async function handleManageBilling() {
    setLoadingPortal(true);
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
      });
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

  const planOrder: PlanName[] = ["basic", "premium", "enterprise"];
  const currentPlanIndex = planOrder.indexOf(plan);

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <PageTitle
          title="Billing & Plans"
          description="Manage your subscription and view usage"
        />
        {subscriptionStatus !== "canceled" && plan !== "basic" && (
          <Button
            variant="outline"
            onClick={handleManageBilling}
            disabled={loadingPortal}
          >
            {loadingPortal ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <ExternalLink className="h-4 w-4 mr-2" />
            )}
            Manage Billing
          </Button>
        )}
      </div>

      {/* Current plan status */}
      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-center gap-3">
          <div className={PLAN_DISPLAY[plan].color}>
            {PLAN_DISPLAY[plan].icon}
          </div>
          <div>
            <p className="font-semibold">
              {PLAN_DISPLAY[plan].name} Plan
              {subscriptionStatus === "trialing" && (
                <span className="ml-2 text-xs bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300 px-2 py-0.5 rounded-full">
                  Trial
                </span>
              )}
              {subscriptionStatus === "past_due" && (
                <span className="ml-2 text-xs bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300 px-2 py-0.5 rounded-full">
                  Past Due
                </span>
              )}
              {subscriptionStatus === "canceled" && (
                <span className="ml-2 text-xs bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 px-2 py-0.5 rounded-full">
                  Canceled
                </span>
              )}
            </p>
            {subscriptionPeriodEnd && subscriptionStatus !== "canceled" && (
              <p className="text-sm text-muted-foreground">
                Renews{" "}
                {new Date(subscriptionPeriodEnd).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Usage meters */}
      <div className="rounded-lg border bg-card p-4 space-y-4">
        <h3 className="font-semibold text-sm">Current Usage</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <UsageMeter
            label="Posts this month"
            current={usage.postsThisMonth}
            max={limits.maxPostsPerMonth}
          />
          <UsageMeter
            label="Authors"
            current={usage.authors}
            max={limits.maxAuthors}
          />
          <UsageMeter
            label="Communities"
            current={usage.communities}
            max={limits.maxCommunities}
          />
          <UsageMeter
            label="Topics"
            current={usage.topics}
            max={limits.maxTopics}
          />
        </div>
      </div>

      {/* Billing interval toggle */}
      <div className="flex items-center justify-center gap-2">
        <button
          className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
            interval === "monthly"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
          onClick={() => setInterval("monthly")}
        >
          Monthly
        </button>
        <button
          className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
            interval === "annual"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
          onClick={() => setInterval("annual")}
        >
          Annual
          <span className="ml-1 text-xs text-green-600 dark:text-green-400 font-medium">
            Save 20%
          </span>
        </button>
      </div>

      {/* Plan cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {planOrder.map((p, index) => {
          const display = PLAN_DISPLAY[p];
          const features = PLAN_FEATURES[p];
          const isCurrent = p === plan;
          const isDowngrade = index < currentPlanIndex;
          const price =
            interval === "annual" ? display.annualPrice : display.price;

          return (
            <div
              key={p}
              className={`rounded-lg border p-5 space-y-4 relative ${
                isCurrent
                  ? "border-primary ring-1 ring-primary"
                  : "border-border"
              } ${p === "premium" ? "md:scale-105 md:shadow-lg" : ""}`}
            >
              {p === "premium" && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-xs font-medium px-3 py-1 rounded-full">
                  Most Popular
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={display.color}>{display.icon}</span>
                  <h3 className="font-semibold">{display.name}</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  {display.description}
                </p>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold">${price}</span>
                <span className="text-muted-foreground text-sm">/month</span>
              </div>

              <Button
                className="w-full"
                variant={
                  isCurrent ? "outline" : isDowngrade ? "ghost" : "default"
                }
                disabled={isCurrent || loadingPlan !== null}
                onClick={() => {
                  if (isDowngrade) {
                    handleManageBilling();
                  } else {
                    handleSubscribe(p);
                  }
                }}
              >
                {loadingPlan === p ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isCurrent ? (
                  "Current Plan"
                ) : isDowngrade ? (
                  "Downgrade"
                ) : (
                  "Upgrade"
                )}
              </Button>

              <ul className="space-y-2">
                {features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm">
                    <Check className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function UsageMeter({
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
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span
          className={`font-medium ${
            isAtLimit ? "text-red-500" : isNearLimit ? "text-amber-500" : ""
          }`}
        >
          {current}/{max}
        </span>
      </div>
      <div className="h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            isAtLimit
              ? "bg-red-500"
              : isNearLimit
                ? "bg-amber-500"
                : "bg-primary"
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
