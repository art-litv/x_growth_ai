"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { RainbowButton } from "@/components/ui/rainbow-button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Check,
  ArrowLeft,
  ArrowUp,
  Zap,
  Crown,
  Rocket,
  Tag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import {
  hasActiveSubscription,
  type PlanName,
  type SubscriptionStatus,
} from "@/lib/plans/limits";
import {
  DEFAULT_BILLING_INTERVAL,
  MONTHLY_DISCOUNT_LABEL,
  PLAN_DISPLAY,
  YEARLY_DISCOUNT_LABEL,
  type BillingInterval,
} from "@/lib/plans/display";
import { Loader } from "@/components/ui/loader";

interface PricingPageClientProps {
  currentPlan?: PlanName;
  subscriptionStatus?: SubscriptionStatus;
  promoCode?: string | null;
  mode?: "default" | "onboarding" | "post-onboarding";
}

const PLAN_ICONS: Record<"basic" | "pro" | "max", React.ReactNode> = {
  basic: <Zap className="h-5 w-5 text-blue-500" />,
  pro: <Crown className="h-5 w-5 text-violet-500" />,
  max: <Rocket className="h-5 w-5 text-amber-500" />,
};

type FeatureItem =
  | string
  | { section: string }
  | { includes: string }
  | { limits: string; details: string[] };

const PLAN_FEATURES: Record<"basic" | "pro" | "max", FeatureItem[]> = {
  basic: [
    { section: "Reply Guy" },
    "Up to 3 Twitter lists",
    "Up to 90 authors from private lists",
    "Up to 900 authors from public lists / month",
    "1 AI re-generation per reply",
    "1 content source",
    "Up to 3 fetches / day",
    "Up to 5 communities",
    { section: "Content Machine" },
    "Up to 60 posts / month",
    "Up to 3 topics",
  ],
  pro: [
    { section: "Reply Guy" },
    { includes: "Basic" },
    {
      limits: "Increased limits",
      details: [
        "4 Twitter lists (from 3)",
        "120 private-list authors (from 90)",
        "1,200 public-list authors / month (from 900)",
        "3 AI re-gens per reply (from 1)",
        "10 communities (from 5)",
        "4 fetches / day (from 3)",
        "4 content sources (from 1)",
      ],
    },
    "Respond to all posts",
    "Post notifications",
    { section: "Content Machine" },
    { includes: "Basic" },
    {
      limits: "Increased limits",
      details: ["120 posts / month (from 60)", "10 topics (from 3)"],
    },
    "AI-generated images",
    "1 AI re-gen per post",
    "Autoposting",
    { section: "Other" },
    "AI Insights",
  ],
  max: [
    { section: "Reply Guy" },
    { includes: "Pro" },
    "Up to 5 Twitter lists",
    "Up to 150 authors from private lists",
    "Up to 1,500 authors from public lists / month",
    "Up to 6 fetches / day",
    "Up to 20 communities",
    { section: "Content Machine" },
    { includes: "Pro" },
    "Up to 180 posts / month",
    "Up to 20 topics",
    { section: "Other" },
    { includes: "Pro" },
    "Multitenancy (role-based account sharing)",
    "Business documentation upload for enhanced AI",
    "Agentic research (1 run/day)",
  ],
};

const planOrder: ("basic" | "pro" | "max")[] = ["basic", "pro", "max"];
const TRIAL_INTERVAL: BillingInterval = "monthly";

export function PricingPageClient({
  currentPlan,
  subscriptionStatus,
  promoCode = null,
  mode = "default",
}: PricingPageClientProps) {
  const router = useRouter();
  const [interval, setInterval] = useState<BillingInterval>(
    DEFAULT_BILLING_INTERVAL,
  );
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [loadingTrialPlan, setLoadingTrialPlan] = useState<string | null>(null);
  const [loadingPortal, setLoadingPortal] = useState(false);

  const isOnboarding = mode === "onboarding";
  const isPostOnboarding = mode === "post-onboarding";
  const isFocusedPricing = isOnboarding || isPostOnboarding;
  const effectivePlan = currentPlan;
  const hasCurrentSubscription = hasActiveSubscription(subscriptionStatus);
  const currentPlanIndex =
    effectivePlan && hasCurrentSubscription
      ? planOrder.indexOf(effectivePlan as "basic" | "pro" | "max")
      : -1;

  async function handleSubscribe(targetPlan: "basic" | "pro" | "max") {
    if (
      !isOnboarding &&
      hasCurrentSubscription &&
      targetPlan === effectivePlan
    ) {
      return;
    }
    setLoadingPlan(targetPlan);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: targetPlan,
          interval,
          trial: false,
          promotionCode: promoCode,
        }),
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

  async function handleChooseBasicDuringTrial() {
    setLoadingPlan("basic");
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: "basic",
          interval,
          trial: false,
          replaceExistingSubscription: true,
          promotionCode: promoCode,
        }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.error(data.error || "Failed to switch to Basic");
      }
    } catch {
      toast.error("Failed to switch to Basic");
    } finally {
      setLoadingPlan(null);
    }
  }

  async function handleStartTrial(targetPlan: "basic" | "pro" | "max") {
    if (hasCurrentSubscription) {
      return;
    }

    setLoadingTrialPlan(targetPlan);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: targetPlan,
          interval: TRIAL_INTERVAL,
          trial: true,
          promotionCode: promoCode,
        }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.error(data.error || "Failed to start free trial");
      }
    } catch {
      toast.error("Failed to start free trial");
    } finally {
      setLoadingTrialPlan(null);
    }
  }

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

  return (
    <div className={cn(isFocusedPricing ? "" : "min-h-screen bg-background")}>
      {promoCode ? (
        <div className="w-full bg-primary/10 border-b border-primary/30">
          <div className="max-w-6xl mx-auto px-6 py-2.5 flex items-center justify-center gap-2 text-sm">
            <Tag className="h-4 w-4 text-primary" />
            <span className="text-foreground">
              Promo code{" "}
              <span className="font-semibold text-primary">{promoCode}</span>{" "}
              will be applied at checkout.
            </span>
          </div>
        </div>
      ) : null}

      {/* Nav — hidden in onboarding */}
      {!isFocusedPricing && (
        <nav className="flex items-center justify-between px-6 py-4 max-w-6xl mx-auto">
          <Button
            variant="ghost"
            size="sm"
            className="cursor-pointer text-muted-foreground hover:text-foreground"
            onClick={() => router.push("/settings/billing")}
          >
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Billing
          </Button>
        </nav>
      )}

      {/* Hero — hidden in onboarding (parent provides title) */}
      {!isFocusedPricing && (
        <div className="text-center pt-10 pb-10 px-6">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground">
            Fuel Your Personal Brand
          </h1>
          <p className="text-muted-foreground mt-4 text-base md:text-lg max-w-xl mx-auto leading-relaxed">
            AI-powered tools to help you write better threads, find your
            audience, and scale your influence on X. Choose the plan that fits
            your ambition.
          </p>
        </div>
      )}

      {isPostOnboarding && (
        <div className="text-center pt-12 pb-4 px-6">
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-foreground">
            Start to use Commeta
          </h1>
          <p className="text-muted-foreground mt-4 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            Choose a plan and start with a free trial. Your onboarding setup is
            ready to use as soon as the trial starts.
          </p>
        </div>
      )}

      {/* Interval toggle */}
      <div
        className={cn(
          "flex items-center justify-center",
          isFocusedPricing ? "mt-8 mb-8" : "mt-8 text-center pb-10 px-6",
        )}
      >
        <div className="flex flex-col items-center gap-4">
          <div className="relative flex items-center gap-3">
            <Badge
              className={cn(
                "absolute right-full top-1/2 mr-3 -translate-y-1/2 border text-[10px] uppercase tracking-wider font-semibold transition-colors",
                interval === "monthly"
                  ? "bg-primary/15 text-primary border-primary/30"
                  : "bg-muted text-muted-foreground border-border",
              )}
            >
              {MONTHLY_DISCOUNT_LABEL}
            </Badge>
            <span
              className={cn(
                "text-sm font-medium transition-colors",
                interval === "monthly"
                  ? "text-foreground"
                  : "text-muted-foreground",
              )}
            >
              Monthly
            </span>
            <Switch
              checked={interval === "annual"}
              onCheckedChange={(checked) =>
                setInterval(checked ? "annual" : "monthly")
              }
            />
            <span
              className={cn(
                "text-sm font-medium transition-colors",
                interval === "annual"
                  ? "text-foreground"
                  : "text-muted-foreground",
              )}
            >
              Annual
            </span>
            <Badge
              className={cn(
                "absolute left-full top-1/2 ml-3 -translate-y-1/2 border text-[10px] uppercase tracking-wider font-semibold transition-colors",
                interval === "annual"
                  ? "bg-primary/15 text-primary border-primary/30"
                  : "bg-muted text-muted-foreground border-border",
              )}
            >
              {YEARLY_DISCOUNT_LABEL}
            </Badge>
          </div>
        </div>
      </div>

      {/* Plan cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto px-6 pb-20 items-start">
        {planOrder.map((p, index) => {
          const display = PLAN_DISPLAY[p];
          const icon = PLAN_ICONS[p];
          const features = PLAN_FEATURES[p];
          const isCurrent =
            !isFocusedPricing && hasCurrentSubscription && p === effectivePlan;
          const isDowngrade =
            !isFocusedPricing &&
            hasCurrentSubscription &&
            index < currentPlanIndex;
          const isTrialChooseBasic =
            !isFocusedPricing &&
            subscriptionStatus === "trialing" &&
            p === "basic" &&
            !isCurrent;
          const isPopular = p === "pro";
          const canStartTrial = !hasCurrentSubscription;
          const price =
            interval === "annual" ? display.annualPrice : display.monthlyPrice;
          const oldPrice =
            interval === "annual"
              ? display.oldAnnualPrice
              : display.oldMonthlyPrice;
          const discountLabel =
            interval === "annual"
              ? YEARLY_DISCOUNT_LABEL
              : MONTHLY_DISCOUNT_LABEL;

          return (
            <div key={p} className="relative">
              {/* BEST VALUE badge — only show when Pro is an upgrade */}
              {isPopular && !isCurrent && !isDowngrade && (
                <div className="absolute -top-3.5 inset-x-0 flex justify-center z-10">
                  <span className="bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-wider px-4 py-1 rounded-full">
                    Best Value
                  </span>
                </div>
              )}

              {isCurrent && (
                <div className="absolute -top-3.5 inset-x-0 flex justify-center z-10">
                  <span className="bg-primary text-primary-foreground text-[11px] font-bold uppercase tracking-wider px-4 py-1 rounded-full">
                    Current Plan
                  </span>
                </div>
              )}

              <div
                className={cn(
                  "rounded-2xl border p-6 md:p-8 flex flex-col bg-card",
                  isPopular && !isCurrent && !isDowngrade
                    ? "border-primary/60 shadow-[0_0_30px_-5px] shadow-primary/20"
                    : "border-border",
                  isCurrent && "border-primary/60",
                  ((isPopular && !isDowngrade) || isCurrent) && "pt-10",
                )}
              >
                {/* Plan name & description */}
                <div className="flex items-center gap-2">
                  {icon}
                  <h3 className="text-xl font-semibold text-foreground">
                    {display.name}
                  </h3>
                </div>
                <p className="text-muted-foreground text-sm mt-1">
                  {display.description}
                </p>

                {/* Price */}
                <div className="mt-6 mb-8">
                  <div className="flex items-baseline gap-2 text-muted-foreground">
                    <span className="text-[11px] font-bold uppercase tracking-wider">
                      Was
                    </span>
                    <span className="text-xl font-semibold line-through decoration-2 decoration-muted-foreground/70">
                      ${oldPrice}
                    </span>
                    <span className="text-xs font-medium">/mo</span>
                  </div>
                  <div className="mt-2 rounded-lg border border-primary/25 bg-primary/[0.07] px-3 py-2.5 shadow-[0_18px_45px_-32px] shadow-primary/70">
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                          Now
                        </span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-4xl md:text-5xl font-bold text-primary tracking-tight">
                            ${price}
                          </span>
                          <span className="text-sm font-semibold text-primary/80">
                            /mo
                          </span>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-primary/30 bg-background px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary shadow-sm">
                        {discountLabel}
                      </span>
                    </div>
                  </div>
                  {interval === "annual" && (
                    <p className="text-xs text-muted-foreground mt-1.5">
                      ${display.annualPrice * 12}/year
                    </p>
                  )}
                </div>

                {/* Features */}
                <ul className="space-y-2 flex-1">
                  {features.map((feature, i) =>
                    typeof feature === "string" ? (
                      <li
                        key={i}
                        className="flex items-start gap-3 text-[12px]"
                      >
                        <span className="flex items-center justify-center h-5 w-5 rounded-full bg-primary/15 shrink-0 mt-0.5">
                          <Check className="h-3 w-3 text-primary" />
                        </span>
                        <span className="text-muted-foreground">{feature}</span>
                      </li>
                    ) : "section" in feature ? (
                      <li
                        key={i}
                        className={cn(
                          "text-[11px] font-semibold uppercase tracking-wider text-foreground/50",
                          i > 0 && "mt-6",
                        )}
                      >
                        {feature.section}
                      </li>
                    ) : "includes" in feature ? (
                      <li
                        key={i}
                        className="text-[11px] italic text-muted-foreground/70"
                      >
                        Everything in {feature.includes}, plus:
                      </li>
                    ) : (
                      <li
                        key={i}
                        className="flex items-start gap-3 text-[12px]"
                      >
                        <span className="flex items-center justify-center h-5 w-5 rounded-full bg-primary/15 shrink-0 mt-0.5">
                          <ArrowUp className="h-3 w-3 text-primary" />
                        </span>
                        <span className="text-muted-foreground">
                          {feature.limits}
                        </span>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              className="shrink-0 mt-0.5 text-muted-foreground/50 hover:text-primary transition-colors cursor-help"
                            >
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 16 16"
                                fill="currentColor"
                                className="h-3.5 w-3.5"
                              >
                                <path
                                  fillRule="evenodd"
                                  d="M15 8A7 7 0 1 1 1 8a7 7 0 0 1 14 0ZM9 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM6.75 8a.75.75 0 0 0 0 1.5h.75v1.75a.75.75 0 0 0 1.5 0v-2.5A.75.75 0 0 0 8.25 8h-1.5Z"
                                  clipRule="evenodd"
                                />
                              </svg>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="max-w-xs">
                            <ul className="space-y-1 py-1">
                              {feature.details.map((d) => (
                                <li
                                  key={d}
                                  className="flex items-center gap-1.5"
                                >
                                  <ArrowUp className="h-3 w-3 text-primary shrink-0" />
                                  {d}
                                </li>
                              ))}
                            </ul>
                          </TooltipContent>
                        </Tooltip>
                      </li>
                    ),
                  )}
                </ul>

                {/* CTA Button */}
                <div className="mt-8 pt-6 border-t border-border">
                  <Button
                    className={cn(
                      "w-full cursor-pointer h-11 text-sm font-medium rounded-lg",
                      isPopular && !isCurrent && !isDowngrade
                        ? "bg-primary hover:bg-primary/90 text-primary-foreground border-0"
                        : "bg-transparent border border-border text-primary hover:bg-primary/10 hover:border-primary/50",
                      isCurrent &&
                        "bg-transparent border border-border text-muted-foreground cursor-default",
                    )}
                    disabled={
                      isCurrent ||
                      loadingPlan !== null ||
                      loadingTrialPlan !== null ||
                      loadingPortal
                    }
                    onClick={() => {
                      if (isTrialChooseBasic) {
                        handleChooseBasicDuringTrial();
                      } else if (isDowngrade) {
                        handleManageBilling();
                      } else {
                        handleSubscribe(p);
                      }
                    }}
                  >
                    {loadingPlan === p || (isDowngrade && loadingPortal) ? (
                      <Loader className="h-4 w-4" />
                    ) : isCurrent ? (
                      "Current Plan"
                    ) : isTrialChooseBasic ? (
                      "Choose Basic"
                    ) : isDowngrade ? (
                      "Downgrade"
                    ) : (
                      `Choose ${display.name}`
                    )}
                  </Button>
                  {canStartTrial && (
                    <span className="mt-2 block w-full">
                      {p === "pro" ? (
                        <RainbowButton
                          type="button"
                          variant="outline"
                          className="h-11 w-full rounded-lg text-sm font-semibold"
                          disabled={
                            isCurrent ||
                            loadingPlan !== null ||
                            loadingTrialPlan !== null ||
                            loadingPortal
                          }
                          onClick={() => handleStartTrial(p)}
                        >
                          {loadingTrialPlan === p ? (
                            <Loader className="h-4 w-4" />
                          ) : (
                            "Try for Free"
                          )}
                        </RainbowButton>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          className="h-11 w-full rounded-lg text-sm font-semibold"
                          disabled={
                            isCurrent ||
                            loadingPlan !== null ||
                            loadingTrialPlan !== null ||
                            loadingPortal
                          }
                          onClick={() => handleStartTrial(p)}
                        >
                          {loadingTrialPlan === p ? (
                            <Loader className="h-4 w-4" />
                          ) : (
                            "Try for Free"
                          )}
                        </Button>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div
        className={cn(
          "text-center text-xs text-muted-foreground max-w-5xl mx-auto px-6",
          isFocusedPricing ? "pt-4" : "pb-8 border-t border-border pt-6",
        )}
      >
        <p>
          Secure payments powered by Stripe. Your data is encrypted and secure.
        </p>
      </div>
    </div>
  );
}
