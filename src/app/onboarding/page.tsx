"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { TwitterSetupStep } from "@/components/onboarding/twitter-setup-step";
import { KeywordsStep } from "@/components/onboarding/keywords-step";
import { PreferencesStep } from "@/components/onboarding/preferences-step";
import { CommunitiesStep } from "@/components/onboarding/communities-step";
import { TwitterListsStep } from "@/components/onboarding/twitter-lists-step";
import { TopicsStep, Topic } from "@/components/onboarding/topics-step";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ChevronLeft } from "lucide-react";
import { ThemeLogo } from "@/components/ui/theme-logo";
import {
  FREE_TRIAL_LIMITS_OVERRIDE,
  type PlanName,
  getEffectiveLimits,
  getDailyGoalLimits,
  isLimitedFreeTrial,
  isPlanName,
  normalizeSubscriptionStatus,
} from "@/lib/plans/limits";
import { TimezoneAutoSync } from "@/components/timezone-auto-sync";
import { trackPurchase, trackStartTrial } from "@/lib/meta-pixel/events";

import { Loader } from "@/components/ui/loader";

const STEPS = [
  {
    id: "twitter-setup",
    title: "Connect Twitter",
    description: "Link your Twitter account",
  },
  {
    id: "topics",
    title: "Topics",
    description: "Select your areas of interest",
  },
  {
    id: "twitter-lists",
    title: "Twitter Lists",
    description: "Import curated lists of authors to follow",
  },
  {
    id: "communities",
    title: "Communities",
    description: "Follow Twitter communities for engagement",
  },
  {
    id: "keywords",
    title: "Keywords",
    description: "Select keywords for your niche",
  },
  {
    id: "preferences",
    title: "Preferences",
    description: "Set your daily goals",
  },
];

const STORAGE_KEY = "onboarding_step";
const PROFILE_STORAGE_KEY = "onboarding_profile";
const ONBOARDING_MAX_COMMUNITIES =
  FREE_TRIAL_LIMITS_OVERRIDE.maxCommunities ?? 1;
const ONBOARDING_MAX_TWITTER_LISTS =
  FREE_TRIAL_LIMITS_OVERRIDE.maxAuthorGroups ?? 1;

export default function OnboardingPage() {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<Topic[]>([]);
  const [topicsSelected, setTopicsSelected] = useState(0);
  const [isHydrated, setIsHydrated] = useState(false);
  const [canProceed, setCanProceed] = useState(false);
  const [communitiesSelected, setCommunitiesSelected] = useState(0);
  const [userPlan, setUserPlan] = useState<PlanName>("basic");
  const [subscriptionStatus, setSubscriptionStatus] = useState("inactive");
  const [planLimitsOverride, setPlanLimitsOverride] = useState<Record<
    string,
    unknown
  > | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  // Load saved step on mount and fetch actual plan
  useEffect(() => {
    const savedProfile = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (savedProfile) {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    }

    const savedStep = localStorage.getItem(STORAGE_KEY);
    if (savedStep) {
      setCurrentStep(parseInt(savedStep, 10));
    }

    // Sync subscription from Stripe if returning from checkout
    const isCheckoutReturn = searchParams.get("checkout_success") === "true";
    const isTrialCheckout = searchParams.get("trial") === "true";
    const checkoutValueParam = searchParams.get("value");
    const checkoutCurrencyParam = searchParams.get("currency");

    (async () => {
      if (isCheckoutReturn) {
        try {
          await fetch("/api/stripe/sync-subscription", { method: "POST" });
        } catch {
          // Webhook may have already synced — continue regardless
        }

        const parsedValue = checkoutValueParam
          ? Number.parseFloat(checkoutValueParam)
          : undefined;
        const value =
          typeof parsedValue === "number" && Number.isFinite(parsedValue)
            ? parsedValue
            : undefined;
        const currency = checkoutCurrencyParam ?? undefined;

        if (isTrialCheckout) {
          trackStartTrial({ value, currency });
        } else if (typeof value === "number" && currency) {
          trackPurchase({ value, currency });
        }

        router.replace("/onboarding");
      }

      // Fetch user's actual plan
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("users")
          .select(
            "subscription_plan, subscription_status, plan_limits_override",
          )
          .eq("id", user.id)
          .single();
        if (data && isPlanName(data.subscription_plan)) {
          setUserPlan(data.subscription_plan);
        }
        setSubscriptionStatus(
          normalizeSubscriptionStatus(data?.subscription_status),
        );
        setPlanLimitsOverride(data?.plan_limits_override ?? null);
      }
    })();

    setIsHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist step to localStorage (only after hydration)
  useEffect(() => {
    if (isHydrated) {
      localStorage.setItem(STORAGE_KEY, currentStep.toString());
    }
  }, [currentStep, isHydrated]);

  // Handle Twitter OAuth callback
  useEffect(() => {
    const twitterConnected = searchParams.get("twitter_connected");
    const twitterError = searchParams.get("twitter_error");

    if (twitterConnected === "true") {
      toast.success("Twitter account connected!");
      const loadProfileAndProceed = async () => {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const { data } = await supabase
            .from("users")
            .select("twitter_description")
            .eq("id", user.id)
            .single();
          if (data?.twitter_description) {
            localStorage.setItem(PROFILE_STORAGE_KEY, data.twitter_description);
          }
        }
        setCurrentStep(1); // Advance to Topics
        router.replace("/onboarding");
      };
      loadProfileAndProceed();
    } else if (twitterError) {
      toast.error(`Twitter connection failed: ${twitterError}`);
      router.replace("/onboarding");
    }
  }, [searchParams, router, supabase]);

  const handleTopicsComplete = (topics: Topic[]) => {
    setSelectedTopics(topics);
    handleNext();
  };

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleTwitterSetupComplete = () => {
    handleNext();
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleComplete = async () => {
    setIsLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("users")
        .update({
          onboarding_completed: true,
          paywall_reached_at: new Date().toISOString(),
        })
        .eq("id", user.id);
      if (error) throw error;

      // Clear saved data on completion
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(PROFILE_STORAGE_KEY);

      toast.success("Onboarding completed!");
      // Force a fresh navigation so middleware sees the updated onboarding state.
      window.location.replace("/pricing?onboarding=complete");
    } catch (error) {
      toast.error("Failed to complete onboarding");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const canGoBack = currentStep > 0;

  const renderStep = () => {
    switch (STEPS[currentStep].id) {
      case "twitter-setup":
        return (
          <TwitterSetupStep
            onNext={handleTwitterSetupComplete}
            onReady={(ready) => setCanProceed(ready)}
          />
        );
      case "topics":
        return (
          <TopicsStep
            onNext={handleTopicsComplete}
            onSelectionChange={setTopicsSelected}
            maxTopics={3}
          />
        );
      case "twitter-lists":
        return (
          <TwitterListsStep
            onNext={handleNext}
            selectedTopics={selectedTopics}
            maxLists={ONBOARDING_MAX_TWITTER_LISTS}
          />
        );
      case "communities":
        return (
          <CommunitiesStep
            onNext={handleNext}
            selectedTopics={selectedTopics}
            onSelectionChange={setCommunitiesSelected}
            maxCommunities={ONBOARDING_MAX_COMMUNITIES}
          />
        );
      case "keywords":
        return <KeywordsStep onNext={handleNext} />;
      case "preferences": {
        const effectiveLimits = getEffectiveLimits(
          userPlan,
          planLimitsOverride as never,
        );
        const dailyGoalLimits = getDailyGoalLimits(effectiveLimits, {
          limitedFreeTrial: isLimitedFreeTrial(
            subscriptionStatus,
            planLimitsOverride as never,
          ),
        });
        return (
          <PreferencesStep
            onNext={handleComplete}
            isLoading={isLoading}
            maxComments={dailyGoalLimits.comments}
            maxPosts={dailyGoalLimits.posts}
          />
        );
      }
      default:
        return null;
    }
  };

  // Show nothing until hydration determines the correct step
  if (!isHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader className="h-8 w-8 text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <TimezoneAutoSync />
      {/* Main content area */}
      <div className="flex-1 flex flex-col items-center p-6 justify-center pb-32">
        <div className="w-full max-w-3xl">
          <div className="mb-6 -ml-1">
            <ThemeLogo width={140} height={45} />
          </div>
          <div className="mb-8">
            <h1 className="text-3xl font-bold">{STEPS[currentStep].title}</h1>
            <p className="text-muted-foreground mt-2">
              {STEPS[currentStep].description}
            </p>
          </div>
          {renderStep()}
        </div>
      </div>

      {/* Bottom fixed area with stepper and navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-6">
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Stepper */}
          <div className="flex items-center gap-2">
            {STEPS.map((step, index) => (
              <div
                key={step.id}
                className={cn(
                  "h-2 flex-1 rounded-full transition-colors",
                  index <= currentStep ? "bg-primary" : "bg-muted",
                )}
              />
            ))}
          </div>

          {/* Navigation */}
          <div className="flex justify-between">
            <Button
              variant="ghost"
              onClick={handleBack}
              disabled={!canGoBack}
              className={cn(!canGoBack && "invisible")}
            >
              <ChevronLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
            <Button
              onClick={async () => {
                const win = window as unknown as {
                  twitterProfileData?: { description: string };
                  topicsSave?: () => Promise<void>;
                  twitterListsSave?: () => Promise<void>;
                  communitiesSave?: () => Promise<void>;
                  keywordsSave?: () => Promise<void>;
                  preferencesSave?: () => Promise<void>;
                };

                switch (STEPS[currentStep].id) {
                  case "twitter-setup":
                    if (win.twitterProfileData) {
                      handleTwitterSetupComplete();
                    }
                    break;
                  case "topics":
                    if (win.topicsSave) await win.topicsSave();
                    break;
                  case "twitter-lists":
                    if (win.twitterListsSave) await win.twitterListsSave();
                    break;
                  case "communities":
                    if (win.communitiesSave) await win.communitiesSave();
                    break;
                  case "keywords":
                    if (win.keywordsSave) await win.keywordsSave();
                    break;
                  case "preferences":
                    if (win.preferencesSave) await win.preferencesSave();
                    break;
                }
              }}
              disabled={
                STEPS[currentStep].id === "twitter-setup"
                  ? !canProceed
                  : STEPS[currentStep].id === "topics"
                    ? topicsSelected === 0
                    : STEPS[currentStep].id === "communities"
                      ? communitiesSelected === 0
                      : isLoading
              }
              size="lg"
            >
              {isLoading && <Loader className="h-4 w-4 mr-2" />}
              {currentStep === STEPS.length - 1 ? "Finish" : "Next"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
