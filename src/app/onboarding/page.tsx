"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { TwitterSetupStep } from "@/components/onboarding/twitter-setup-step";
import { KeywordsStep } from "@/components/onboarding/keywords-step";
import { CategoriesStep } from "@/components/onboarding/categories-step";
import { PreferencesStep } from "@/components/onboarding/preferences-step";
import { CommunitiesStep } from "@/components/onboarding/communities-step";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ChevronLeft } from "lucide-react";

const STEPS = [
  {
    id: "twitter-setup",
    title: "Connect Twitter",
    description: "Link your Twitter account",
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
    id: "categories",
    title: "Content",
    description: "Organize your content strategy",
  },
  {
    id: "preferences",
    title: "Preferences",
    description: "Set your daily goals",
  },
];

export default function OnboardingPage() {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [profileDescription, setProfileDescription] = useState("");
  const [userInterests, setUserInterests] = useState<string[]>([]);
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  // Handle Twitter OAuth callback
  useEffect(() => {
    const twitterConnected = searchParams.get("twitter_connected");
    const twitterError = searchParams.get("twitter_error");

    if (twitterConnected === "true") {
      toast.success("Twitter account connected!");
      // Move to communities step after successful connection
      setCurrentStep(1);
      // Clear URL params
      router.replace("/onboarding");
    } else if (twitterError) {
      toast.error(`Twitter connection failed: ${twitterError}`);
      router.replace("/onboarding");
    }
  }, [searchParams, router]);

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleTwitterSetupComplete = (
    description: string,
    interests?: string[],
  ) => {
    setProfileDescription(description);
    if (interests) {
      setUserInterests(interests);
    }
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

      toast.success("Onboarding completed!");
      router.push("/");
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
        return <TwitterSetupStep onNext={handleTwitterSetupComplete} />;
      case "communities":
        return (
          <CommunitiesStep onNext={handleNext} userInterests={userInterests} />
        );
      case "keywords":
        return (
          <KeywordsStep
            onNext={handleNext}
            profileDescription={profileDescription}
          />
        );
      case "categories":
        return <CategoriesStep onNext={handleNext} />;
      case "preferences":
        return (
          <PreferencesStep onNext={handleComplete} isLoading={isLoading} />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Main content area */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 pb-32">
        <div className="w-full max-w-3xl">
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

          {/* Navigation - Back button only, Continue is in each step */}
          <div className="flex justify-start">
            <Button
              variant="ghost"
              onClick={handleBack}
              disabled={!canGoBack}
              className={cn(!canGoBack && "invisible")}
            >
              <ChevronLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
