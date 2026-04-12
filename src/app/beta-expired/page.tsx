"use client";

import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { FlaskConical, Heart, CheckCircle2, Star } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ThemeLogo } from "@/components/ui/theme-logo";

import { OrbitLoader } from "@/components/ui/orbit-loader";

const RATINGS = [1, 2, 3, 4, 5] as const;
const BETA_FEEDBACK_KEY = "beta_feedback_submitted";

export default function BetaExpiredPage() {
  const [feedback, setFeedback] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Check if the user already submitted beta feedback
  useEffect(() => {
    if (localStorage.getItem(BETA_FEEDBACK_KEY) === "true") {
      setSubmitted(true);
    }
    setIsLoading(false);
  }, []);

  const handleSubmit = async () => {
    if (!feedback.trim() && !rating) {
      toast.error("Please share your experience or select a rating");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "other",
          title: `Open Beta Feedback${rating ? ` (${rating}/5 stars)` : ""}`,
          description: feedback.trim() || null,
          pageUrl: window.location.href,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to submit");
      }

      setSubmitted(true);
      localStorage.setItem(BETA_FEEDBACK_KEY, "true");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit feedback",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <OrbitLoader className="h-8 w-8 text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-lg space-y-8">
        {/* Logo */}
        <div className="flex justify-center">
          <ThemeLogo width={160} height={50} />
        </div>

        {/* Main Card */}
        <Card>
          <CardContent className="px-6 py-8 space-y-6">
            {submitted ? (
              /* ── Success state ── */
              <div className="flex flex-col items-center text-center gap-4 py-4">
                <CheckCircle2 className="h-14 w-14 text-green-500" />
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold tracking-tight">
                    Thank you!
                  </h2>
                  <p className="text-muted-foreground">
                    Your feedback means a lot to us. We&apos;ll use it to make
                    the product even better.
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="text-xs text-muted-foreground mt-2"
                >
                  Stay tuned for the official release
                </Badge>
              </div>
            ) : (
              /* ── Feedback form ── */
              <>
                <div className="flex flex-col items-center text-center gap-3">
                  <div className="rounded-full bg-violet-500/15 p-3">
                    <FlaskConical className="h-8 w-8 text-violet-500" />
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-2xl font-bold tracking-tight">
                      Thank You for Trying Open Beta!
                    </h1>
                    <p className="text-muted-foreground text-sm leading-relaxed">
                      Your 7-day Open Beta trial has ended. We truly appreciate
                      you being part of this journey with us.
                    </p>
                  </div>
                  <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30 text-xs">
                    Trial Ended
                  </Badge>
                </div>

                {/* Star rating */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-center block">
                    How was your experience?
                  </label>
                  <div className="flex justify-center gap-1.5">
                    {RATINGS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRating(r)}
                        className="p-1 transition-transform hover:scale-110 cursor-pointer"
                      >
                        <Star
                          className={cn(
                            "h-8 w-8 transition-colors",
                            rating !== null && r <= rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-muted-foreground/30",
                          )}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Feedback textarea */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Share your thoughts{" "}
                    <span className="text-muted-foreground font-normal">
                      (optional)
                    </span>
                  </label>
                  <Textarea
                    placeholder="What did you like? What could be improved? Any features you'd love to see?"
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    rows={4}
                    maxLength={2000}
                  />
                  <p className="text-xs text-muted-foreground text-right">
                    {feedback.length}/2000
                  </p>
                </div>

                {/* Submit */}
                <Button
                  className="w-full cursor-pointer"
                  onClick={handleSubmit}
                  disabled={isSubmitting || (!feedback.trim() && !rating)}
                  size="lg"
                >
                  {isSubmitting ? (
                    <>
                      <OrbitLoader className="h-4 w-4 mr-2" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Heart className="h-4 w-4 mr-2" />
                      Submit Feedback
                    </>
                  )}
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        {/* Footer */}
        <p className="text-center text-sm text-muted-foreground">
          The official release is coming soon. Stay tuned!
        </p>
      </div>
    </div>
  );
}
