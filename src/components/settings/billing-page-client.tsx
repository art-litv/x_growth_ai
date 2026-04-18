"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ExternalLink,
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
import {
  canManageBilling,
  hasActiveSubscription,
  normalizeSubscriptionStatus,
  type PlanName,
  type PlanLimits,
  type SubscriptionStatus,
} from "@/lib/plans/limits";

import { Loader } from "@/components/ui/loader";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

interface BillingPageClientProps {
  plan: PlanName;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPeriodEnd: string | null;
  scheduledForCancellation?: boolean;
  hasStripeBillingAccount?: boolean;
  usageResetAt: string | null;
  limits: PlanLimits;
  publicAuthorsMonthlyLimit: number;
  usage: {
    authors: number;
    authorGroups: number;
    communities: number;
    topics: number;
    postsThisMonth: number;
    publicAuthorsHeld: number;
    publicAuthorsThisMonth: number;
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
  basic: {
    name: "Basic",
    price: 29,
    description: "For aspiring creators just starting their journey.",
    icon: <Zap className="h-5 w-5" />,
  },
  test: {
    name: "Test",
    price: 29,
    description: "Daily test subscription with Basic-equivalent limits.",
    icon: <Zap className="h-5 w-5" />,
  },
  pro: {
    name: "Pro",
    price: 59,
    description: "For serious creators scaling their influence.",
    icon: <Crown className="h-5 w-5" />,
  },
  max: {
    name: "Max",
    price: 189,
    description: "For power users, teams, and agencies at scale.",
    icon: <Rocket className="h-5 w-5" />,
  },
};

export function BillingPageClient({
  plan,
  subscriptionStatus,
  subscriptionPeriodEnd,
  scheduledForCancellation = false,
  hasStripeBillingAccount = false,
  usageResetAt,
  limits,
  publicAuthorsMonthlyLimit,
  usage,
}: BillingPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState("");
  const [cancelingSubscription, setCancelingSubscription] = useState(false);
  const [hasScheduledCancellation, setHasScheduledCancellation] =
    useState(false);
  const [scheduledCancellationEnd, setScheduledCancellationEnd] = useState<
    string | null
  >(null);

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

  const effectivePlan = plan;
  const normalizedStatus = normalizeSubscriptionStatus(subscriptionStatus);
  const currentDisplay = PLAN_DISPLAY[effectivePlan] ?? PLAN_DISPLAY.basic;
  const billingIsManageable =
    canManageBilling(normalizedStatus) && hasStripeBillingAccount;
  const hasPaidAccess = hasActiveSubscription(normalizedStatus);
  const isCancellationScheduled =
    normalizedStatus === "canceled" ||
    scheduledForCancellation ||
    hasScheduledCancellation ||
    scheduledCancellationEnd !== null;
  const isTrialing = normalizedStatus === "trialing";
  const needsPaymentAttention =
    normalizedStatus === "past_due" || normalizedStatus === "unpaid";
  const displaySubscriptionPeriodEnd =
    scheduledCancellationEnd ?? subscriptionPeriodEnd;
  const statusLabelMap: Record<SubscriptionStatus, string> = {
    active: "Active",
    trialing: "Trialing",
    past_due: "Past Due",
    canceled: "Canceled",
    unpaid: "Unpaid",
    incomplete: "Payment Incomplete",
    incomplete_expired: "Checkout Expired",
    paused: "Paused",
    inactive: "Inactive",
  };
  const statusToneClassMap: Record<SubscriptionStatus, string> = {
    active:
      "bg-green-500/15 text-green-600 dark:text-green-400 border-green-500/30",
    trialing: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
    past_due:
      "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    canceled:
      "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    unpaid: "text-destructive border-destructive/30 bg-destructive/10",
    incomplete:
      "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    incomplete_expired:
      "text-destructive border-destructive/30 bg-destructive/10",
    paused:
      "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    inactive: "text-muted-foreground border-border bg-muted/40",
  };
  const statusLabel =
    isCancellationScheduled && normalizedStatus !== "canceled"
      ? "Cancellation Scheduled"
      : statusLabelMap[normalizedStatus];
  const statusToneClass =
    isCancellationScheduled && normalizedStatus !== "canceled"
      ? statusToneClassMap.canceled
      : statusToneClassMap[normalizedStatus];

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

  function handleCancelDialogChange(open: boolean) {
    if (cancelingSubscription) {
      return;
    }

    setCancelDialogOpen(open);

    if (!open) {
      setCancelFeedback("");
    }
  }

  async function handleCancelSubscription() {
    setCancelingSubscription(true);
    try {
      const res = await fetch("/api/stripe/cancel-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback: cancelFeedback,
          pageUrl: window.location.href,
          userAgent: navigator.userAgent,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Failed to cancel subscription");
        return;
      }

      const currentPeriodEnd =
        typeof data.currentPeriodEnd === "string"
          ? data.currentPeriodEnd
          : null;

      setHasScheduledCancellation(true);
      setScheduledCancellationEnd(currentPeriodEnd);
      setCancelDialogOpen(false);
      setCancelFeedback("");

      if (currentPeriodEnd) {
        toast.info(
          `Your plan will remain active until ${new Date(
            currentPeriodEnd,
          ).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          })}. You will not be billed anymore.`,
        );
      } else {
        toast.info(
          "Your subscription has been canceled. You will not be billed anymore.",
        );
      }

      router.refresh();
    } catch {
      toast.error("Failed to cancel subscription");
    } finally {
      setCancelingSubscription(false);
    }
  }

  // Posts usage for main meter
  const postsPercentage =
    limits.maxPostsPerMonth > 0
      ? Math.min((usage.postsThisMonth / limits.maxPostsPerMonth) * 100, 100)
      : 0;

  const now = new Date();
  const resetDate = usageResetAt ? new Date(usageResetAt) : null;
  const hoursUntilReset = resetDate
    ? Math.max(
        0,
        Math.ceil((resetDate.getTime() - now.getTime()) / (1000 * 60 * 60)),
      )
    : null;
  const daysUntilReset = resetDate
    ? Math.max(
        0,
        Math.ceil(
          (resetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
        ),
      )
    : null;
  const resetBadgeLabel =
    plan === "test"
      ? hoursUntilReset === null
        ? "Resets daily"
        : hoursUntilReset <= 24
          ? "Resets tomorrow"
          : `Resets in ${hoursUntilReset} hours`
      : daysUntilReset === null
        ? "Resets every 30 days"
        : `Resets in ${daysUntilReset} days`;
  const postsUsageLabel = plan === "test" ? "Posts today" : "Posts this cycle";
  const usageWarningLabel =
    plan === "test"
      ? "You've reached your daily post limit."
      : "You've reached your post limit for this billing cycle.";
  const usageProgressLabel =
    plan === "test"
      ? `${Math.round(postsPercentage)}% of today's posts used.`
      : `${Math.round(postsPercentage)}% of this billing cycle's posts used.`;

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
          {needsPaymentAttention && (
            <Card className="border-amber-500/30 bg-amber-500/10">
              <CardContent className="px-6 py-5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-medium text-amber-700 dark:text-amber-300">
                    Payment issue detected
                  </p>
                  <p className="text-sm text-amber-700/90 dark:text-amber-200/90">
                    Your subscription is {statusLabel.toLowerCase()}. Update
                    your payment method in Stripe to restore full access.
                  </p>
                </div>
                <Button
                  variant="outline"
                  className="cursor-pointer shrink-0 border-amber-500/40 bg-background/80"
                  onClick={handleManageBilling}
                  disabled={loadingPortal}
                >
                  {loadingPortal ? (
                    <Loader className="h-4 w-4 mr-1.5" />
                  ) : (
                    <CreditCard className="h-4 w-4 mr-1.5" />
                  )}
                  Update payment
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Current Plan Card */}
          <Card>
            <CardContent className="px-6 space-y-5">
              {/* Top row: plan info (left) ↔ actions (right, centered) */}
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <Badge
                    variant="outline"
                    className={cn("text-xs", statusToneClass)}
                  >
                    {statusLabel}
                  </Badge>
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
                  {billingIsManageable && (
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
              {displaySubscriptionPeriodEnd &&
                normalizedStatus !== "inactive" && (
                  <div className="border-t border-border pt-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {isTrialing && !isCancellationScheduled
                          ? "Trial ends"
                          : isCancellationScheduled
                            ? "Access ends"
                            : hasPaidAccess
                              ? "Next billing date"
                              : "Billing period end"}
                      </span>
                      <span className="font-medium">
                        {new Date(
                          displaySubscriptionPeriodEnd,
                        ).toLocaleDateString("en-US", {
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    {isTrialing && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Cancel anytime from the billing portal before the trial
                        ends.
                      </p>
                    )}
                    {isCancellationScheduled && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Your subscription will remain active until this date.
                        You will not be charged again unless you start a new
                        subscription.
                      </p>
                    )}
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
                  {resetBadgeLabel}
                </Badge>
              </div>

              {/* Main progress bar — posts */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {postsUsageLabel}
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
                      ? usageWarningLabel
                      : usageProgressLabel}
                  </p>
                )}
              </div>

              {/* Individual meters */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-5 pt-4 border-t border-border">
                <MiniMeter
                  label="Private-list authors"
                  current={usage.authors}
                  max={limits.maxAuthors}
                  sublabel="Plan cap"
                />
                <MiniMeter
                  label="Public-list authors"
                  current={usage.publicAuthorsHeld}
                  max={publicAuthorsMonthlyLimit}
                  sublabel="Currently held"
                />
                <MiniMeter
                  label="Public imports"
                  current={usage.publicAuthorsThisMonth}
                  max={publicAuthorsMonthlyLimit}
                  sublabel="This month"
                />
                <MiniMeter
                  label="Author Groups"
                  current={usage.authorGroups}
                  max={limits.maxAuthorGroups}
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
          {billingIsManageable && !isCancellationScheduled && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setCancelDialogOpen(true)}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                disabled={cancelingSubscription}
              >
                {cancelingSubscription ? (
                  <Loader className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                {isTrialing ? "Cancel Trial" : "Cancel Subscription"}
              </button>
            </div>
          )}
        </div>

        {/* ===== RIGHT COLUMN ===== */}
        <div className="space-y-6">
          {/* Payment Method */}
          <Card>
            <CardContent className="px-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Payment Method</h3>
                {billingIsManageable && (
                  <button
                    onClick={handleManageBilling}
                    className="text-sm text-primary hover:underline cursor-pointer"
                  >
                    Update
                  </button>
                )}
              </div>
              {billingIsManageable ? (
                <div className="flex items-center gap-3">
                  <div className="rounded-lg border bg-muted/50 p-2">
                    <CreditCard className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Managed via Stripe</p>
                    <p className="text-sm text-muted-foreground">
                      Open the billing portal to manage payment methods and your
                      subscription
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
                    {billingIsManageable
                      ? "Manage invoices, update payment info, or resolve billing issues through the Stripe portal."
                      : "Choose a paid plan to start your subscription and unlock billing management."}
                  </p>
                </div>
                <Button
                  variant="outline"
                  className="cursor-pointer"
                  onClick={
                    billingIsManageable
                      ? handleManageBilling
                      : () => router.push("/pricing")
                  }
                  disabled={billingIsManageable ? loadingPortal : false}
                >
                  {billingIsManageable && loadingPortal ? (
                    <Loader className="h-4 w-4 mr-1.5" />
                  ) : (
                    <ExternalLink className="h-4 w-4 mr-1.5" />
                  )}
                  {billingIsManageable ? "Billing Portal" : "View Plans"}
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

      <Dialog open={cancelDialogOpen} onOpenChange={handleCancelDialogChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Are you sure you would like to cancel your subscription?
            </DialogTitle>
            <DialogDescription>
              Your subscription will stay active until the end of your current
              billing period. After that, you will not be billed anymore unless
              you subscribe again.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                What can we do better?{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </label>
              <Textarea
                value={cancelFeedback}
                onChange={(event) => setCancelFeedback(event.target.value)}
                placeholder="Tell us what made you want to cancel."
                rows={4}
                maxLength={1000}
                disabled={cancelingSubscription}
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="destructive"
                onClick={handleCancelSubscription}
                disabled={cancelingSubscription}
              >
                {cancelingSubscription ? (
                  <>
                    <Loader className="mr-2 h-4 w-4" />
                    Canceling...
                  </>
                ) : (
                  "Yes, I confirm"
                )}
              </Button>
              <Button
                variant="outline"
                onClick={() => handleCancelDialogChange(false)}
                disabled={cancelingSubscription}
              >
                No, I want to keep my subscription
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MiniMeter({
  label,
  current,
  max,
  sublabel,
}: {
  label: string;
  current: number;
  max: number;
  sublabel?: string;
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
      {sublabel && (
        <span className="text-xs text-muted-foreground">{sublabel}</span>
      )}
    </div>
  );
}
