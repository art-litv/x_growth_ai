import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getUserPlan } from "@/lib/plans/limits";
import { PricingPageClient } from "@/components/pricing/pricing-page-client";

type PricingPageProps = {
  searchParams?:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>;
};

export default async function PricingPage({ searchParams }: PricingPageProps = {}) {
  const resolvedSearchParams =
    searchParams instanceof Promise ? await searchParams : searchParams ?? {};
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const userPlan = await getUserPlan(supabase, user.id);

  return (
    <PricingPageClient
      currentPlan={userPlan.plan}
      subscriptionStatus={userPlan.subscriptionStatus}
      mode={
        resolvedSearchParams.onboarding === "complete"
          ? "post-onboarding"
          : resolvedSearchParams.onboarding === "1"
            ? "onboarding"
            : "default"
      }
    />
  );
}
