"use client";

/**
 * Open Beta: plan selection step is no longer used.
 * All users automatically receive the Open Beta plan.
 * Kept as a stub to avoid breaking imports.
 */

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Check, Loader2, ArrowUp, Zap, Crown, Rocket } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import type { PlanName } from "@/lib/plans/limits";

const PLAN_DISPLAY: Record<
  PlanName,
  {
    label: string;
    price: number;
    annualPrice: number;
    description: string;
    icon: React.ReactNode;
  }
> = {
  open_beta: {
    label: "Open Beta",
    price: 0,
    annualPrice: 0,
    description: "Free access during Open Beta.",
    icon: <Zap className="h-5 w-5 text-green-500" />,
  },
  basic: {
    label: "Basic",
    price: 29,
    annualPrice: 23,
    description: "For aspiring creators just starting their journey.",
    icon: <Zap className="h-5 w-5 text-blue-500" />,
  },
  pro: {
    label: "Pro",
    price: 79,
    annualPrice: 63,
    description: "For serious creators scaling their influence.",
    icon: <Crown className="h-5 w-5 text-violet-500" />,
  },
  max: {
    label: "Max",
    price: 199,
    annualPrice: 159,
    description: "For power users, teams, and agencies at scale.",
    icon: <Rocket className="h-5 w-5 text-amber-500" />,
  },
};

type FeatureItem =
  | string
  | { section: string }
  | { includes: string }
  | { limits: string; details: string[] };

const PLAN_FEATURES: Record<PlanName, FeatureItem[]> = {
  open_beta: [
    "All Pro features included",
    "Free during Open Beta period",
  ],
  basic: [
    { section: "Reply Guy" },
    "Up to 10 tracked accounts",
    "1 AI re-generation per reply",
    "1 content source",
    "Twitter list support",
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
        "30 tracked accounts (from 10)",
        "3 AI re-gens per reply (from 1)",
        "10 communities (from 5)",
        "Multiple content sources (from 1)",
      ],
    },
    "Force refresh post queue",
    "Respond to all posts",
    "Post notifications",
    { section: "Content Machine" },
    { includes: "Basic" },
    {
      limits: "Increased limits",
      details: ["300 posts / month (from 60)", "10 topics (from 3)"],
    },
    "AI-generated images",
    "Up to 3 AI re-gens per post",
    "Autoposting",
    "Engagement heat map",
    { section: "Other" },
    "AI Insights",
  ],
  max: [
    { section: "Reply Guy" },
    { includes: "Pro" },
    "Up to 100 tracked accounts",
    "Up to 20 communities",
    { section: "Content Machine" },
    { includes: "Pro" },
    "Up to 1,000 posts / month",
    "Up to 20 topics",
    { section: "Other" },
    { includes: "Pro" },
    "Business documentation upload for enhanced AI",
    "Custom organization dashboard (coming soon)",
  ],
};

const planOrder: PlanName[] = ["basic", "pro", "max"];


export function PlanSelectionStep() {
  return null;
}
