"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { PricingPageClient } from "@/components/pricing/pricing-page-client";
import { TwitterSetupStep } from "@/components/onboarding/twitter-setup-step";
import { KeywordsStep } from "@/components/onboarding/keywords-step";
import { PreferencesStep } from "@/components/onboarding/preferences-step";
import { CommunitiesStep } from "@/components/onboarding/communities-step";
import { TwitterListsStep } from "@/components/onboarding/twitter-lists-step";
import { TopicsStep, Topic } from "@/components/onboarding/topics-step";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ChevronLeft, Loader2 } from "lucide-react";
import { ThemeLogo } from "@/components/ui/theme-logo";
import { type PlanName, PLAN_LIMITS } from "@/lib/plans/limits";

const STEPS = [
  {
    id: "plan-selection",
    title: "Choose Your Plan",
    description: "Select the plan that fits your ambition",
  },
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

export default function OnboardingPage() {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<Topic[]>([]);
  const [topicsSelected, setTopicsSelected] = useState(0);
  const [isHydrated, setIsHydrated] = useState(false);
  const [canProceed, setCanProceed] = useState(false);
  const [communitiesSelected, setCommunitiesSelected] = useState(0);
  const [userPlan, setUserPlan] = useState<PlanName>("basic");
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  // Fetch user's subscription plan and verify subscription exists
  const fetchUserData = async (): Promise<{
    hasSubscription: boolean;
    plan: PlanName;
  }> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { hasSubscription: false, plan: "basic" };

    const { data } = await supabase
      .from("users")
      .select("subscription_plan, stripe_subscription_id")
      .eq("id", user.id)
      .single();

    const plan = (data?.subscription_plan as PlanName) || "basic";
    const hasSubscription = !!data?.stripe_subscription_id;

    if (hasSubscription) {
      setUserPlan(plan);
    }

    return { hasSubscription, plan };
  };

  // Load step, handle checkout success, and verify subscription on mount
  useEffect(() => {
    const init = async () => {
      const savedProfile = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (savedProfile) {
        localStorage.removeItem(PROFILE_STORAGE_KEY);
      }

      // Handle checkout success FIRST — before rendering anything
      const checkoutSuccess = searchParams.get("checkout_success");
      if (checkoutSuccess === "true") {
        await fetchUserData();
        toast.success("Subscription activated! Let's finish setting up.");
        setCurrentStep(1); // Advance to Twitter connect
        router.replace("/onboarding");
        setIsHydrated(true);
        return;
      }

      const savedStep = localStorage.getItem(STORAGE_KEY);
      if (savedStep && parseInt(savedStep, 10) > 0) {
        // Resuming past step 0 — verify user still has a subscription
        const { hasSubscription } = await fetchUserData();
        if (hasSubscription) {
          setCurrentStep(parseInt(savedStep, 10));
        } else {
          // No subscription — reset to step 0
          localStorage.setItem(STORAGE_KEY, "0");
          setCurrentStep(0);
        }
      } else {
        await fetchUserData();
      }

      setIsHydrated(true);
    };
    init();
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
        setCurrentStep(2); // Advance to Topics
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
    // Plan is already purchased at step 0, just advance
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

      await supabase
        .from("users")
        .update({ onboarding_completed: true })
        .eq("id", user.id);

      // Clear saved data on completion
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(PROFILE_STORAGE_KEY);

      toast.success("Onboarding completed!");
      router.push("/");
    } catch (error) {
      toast.error("Failed to complete onboarding");
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  // Don't allow going back to plan selection (step 0) since it's already purchased
  const canGoBack = currentStep > 1;
  const isPlanStep = STEPS[currentStep].id === "plan-selection";

  const renderStep = () => {
    switch (STEPS[currentStep].id) {
      case "plan-selection":
        return <PricingPageClient mode="onboarding" />;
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
            maxAuthors={PLAN_LIMITS[userPlan].maxAuthors}
          />
        );
      case "communities":
        return (
          <CommunitiesStep
            onNext={handleNext}
            selectedTopics={selectedTopics}
            onSelectionChange={setCommunitiesSelected}
            maxCommunities={PLAN_LIMITS[userPlan].maxCommunities}
          />
        );
      case "keywords":
        return <KeywordsStep onNext={handleNext} />;
      case "preferences": {
        const planLimits = PLAN_LIMITS[userPlan];
        const maxDailyPosts = Math.max(
          1,
          Math.floor(planLimits.maxPostsPerMonth / 30),
        );
        return (
          <PreferencesStep
            onNext={handleComplete}
            isLoading={isLoading}
            maxLikes={planLimits.maxDailyReplyGuyPosts}
            maxComments={planLimits.maxDailyReplyGuyPosts}
            maxPosts={maxDailyPosts}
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
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Main content area */}
      <div
        className={cn(
          "flex-1 flex flex-col items-center p-6",
          isPlanStep ? "pt-10" : "justify-center pb-32",
        )}
      >
        <div className={cn("w-full", isPlanStep ? "max-w-5xl" : "max-w-3xl")}>
          <div className="mb-6 -ml-1">
            <ThemeLogo width={140} height={45} />
          </div>
          <div className={cn("mb-8", isPlanStep && "text-center")}>
            <h1 className="text-3xl font-bold">{STEPS[currentStep].title}</h1>
            <p className="text-muted-foreground mt-2">
              {STEPS[currentStep].description}
            </p>
          </div>
          {renderStep()}
        </div>
      </div>

      {/* Bottom fixed area with stepper and navigation — hidden on plan step */}
      {!isPlanStep && (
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
                {isLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                {currentStep === STEPS.length - 1 ? "Finish" : "Next"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
