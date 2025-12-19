"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { TwitterSetupStep } from "@/components/onboarding/twitter-setup-step";
import { KeywordsStep } from "@/components/onboarding/keywords-step";
import { CategoriesStep } from "@/components/onboarding/categories-step";
import { PreferencesStep } from "@/components/onboarding/preferences-step";
import { toast } from "sonner";

const STEPS = [
  {
    id: "twitter-setup",
    title: "Connect Twitter",
    description: "Link your Twitter account",
  },
  {
    id: "keywords",
    title: "Keywords",
    description: "Select keywords for your niche",
  },
  {
    id: "categories",
    title: "Categories",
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
  const router = useRouter();
  const supabase = createClient();

  const progress = ((currentStep + 1) / STEPS.length) * 100;

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleTwitterSetupComplete = (description: string) => {
    setProfileDescription(description);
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

  const renderStep = () => {
    switch (STEPS[currentStep].id) {
      case "twitter-setup":
        return <TwitterSetupStep onNext={handleTwitterSetupComplete} />;
      case "keywords":
        return (
          <KeywordsStep
            onNext={handleNext}
            onBack={handleBack}
            profileDescription={profileDescription}
          />
        );
      case "categories":
        return <CategoriesStep onNext={handleNext} onBack={handleBack} />;
      case "preferences":
        return (
          <PreferencesStep
            onNext={handleComplete}
            onBack={handleBack}
            isLoading={isLoading}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <div className="space-y-2">
            <Progress value={progress} className="h-2" />
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>
                Step {currentStep + 1} of {STEPS.length}
              </span>
              <span>{STEPS[currentStep].title}</span>
            </div>
          </div>
          <CardTitle className="text-xl mt-4">
            {STEPS[currentStep].title}
          </CardTitle>
          <CardDescription>{STEPS[currentStep].description}</CardDescription>
        </CardHeader>
        <CardContent>{renderStep()}</CardContent>
      </Card>
    </div>
  );
}
