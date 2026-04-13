"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquarePlus, Bug, Lightbulb, HelpCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import { Loader } from "@/components/ui/loader";

const FEEDBACK_TYPES = [
  { value: "bug", label: "Bug", icon: Bug, color: "text-red-500" },
  {
    value: "feature",
    label: "Feature Request",
    icon: Lightbulb,
    color: "text-amber-500",
  },
  { value: "other", label: "Other", icon: HelpCircle, color: "text-blue-500" },
] as const;

type FeedbackType = (typeof FEEDBACK_TYPES)[number]["value"];

export const OPEN_FEEDBACK_WIDGET_EVENT = "commeta:open-feedback-widget";

export function FeedbackWidget() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>("feature");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const resetForm = () => {
    setType("feature");
    setTitle("");
    setDescription("");
    setSubmitted(false);
  };

  const handleClose = () => {
    setOpen(false);
    // Reset after animation
    setTimeout(resetForm, 200);
  };

  useEffect(() => {
    const handleOpen = () => setOpen(true);

    window.addEventListener(OPEN_FEEDBACK_WIDGET_EVENT, handleOpen);
    return () => {
      window.removeEventListener(OPEN_FEEDBACK_WIDGET_EVENT, handleOpen);
    };
  }, []);

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast.error("Please add a title");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          title,
          description,
          pageUrl: window.location.href,
          userAgent: navigator.userAgent,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to submit");
      }

      setSubmitted(true);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit feedback",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed right-0 top-1/2 -translate-y-1/2 z-50 bg-primary text-primary-foreground px-2 py-3 rounded-l-lg shadow-lg hover:pr-3 transition-all duration-200 flex items-center gap-1.5 writing-vertical cursor-pointer"
        style={{ writingMode: "vertical-rl", textOrientation: "mixed" }}
      >
        <MessageSquarePlus className="h-4 w-4 rotate-90" />
        <span className="text-xs font-medium tracking-wide">Feedback</span>
      </button>

      <Dialog
        open={open}
        onOpenChange={(v) => (v ? setOpen(true) : handleClose())}
      >
        <DialogContent className="sm:max-w-md">
          {submitted ? (
            <div className="flex flex-col items-center justify-center py-8 gap-3">
              <CheckCircle2 className="h-12 w-12 text-green-500" />
              <h3 className="text-lg font-semibold">Thank you!</h3>
              <p className="text-sm text-muted-foreground text-center">
                Your feedback has been submitted. We&apos;ll review it shortly.
              </p>
              <div className="flex gap-2 mt-2">
                <Button variant="outline" onClick={handleClose}>
                  Close
                </Button>
                <Button
                  onClick={() => {
                    resetForm();
                  }}
                >
                  Submit more
                </Button>
              </div>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Send Feedback</DialogTitle>
              </DialogHeader>

              <div className="space-y-4">
                {/* Type selector */}
                <div className="flex gap-2">
                  {FEEDBACK_TYPES.map((ft) => {
                    const Icon = ft.icon;
                    return (
                      <button
                        key={ft.value}
                        onClick={() => setType(ft.value)}
                        className={cn(
                          "flex-1 flex flex-col items-center justify-center gap-1 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer",
                          type === ft.value
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border hover:bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-5 w-5",
                            type === ft.value && ft.color,
                          )}
                        />
                        <div className={`text-xs`}>{ft.label}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Title */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Title</label>
                  <Input
                    placeholder={
                      type === "bug"
                        ? "What went wrong?"
                        : type === "feature"
                          ? "What would you like to see?"
                          : "What's on your mind?"
                    }
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                  />
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    Description{" "}
                    <span className="text-muted-foreground font-normal">
                      (optional)
                    </span>
                  </label>
                  <Textarea
                    placeholder="Add any details, steps to reproduce, or suggestions..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    maxLength={2000}
                  />
                  <p className="text-xs text-muted-foreground text-right">
                    {description.length}/2000
                  </p>
                </div>

                {/* Submit */}
                <Button
                  className="w-full"
                  onClick={handleSubmit}
                  disabled={isSubmitting || !title.trim()}
                >
                  {isSubmitting ? (
                    <>
                      <Loader className="h-4 w-4 mr-2" />
                      Submitting...
                    </>
                  ) : (
                    "Submit Feedback"
                  )}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
