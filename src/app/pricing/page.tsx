import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getUserPlan } from "@/lib/plans/limits";
import { PricingPageClient } from "@/components/pricing/pricing-page-client";
import { DiscountCountdownBanner } from "@/components/pricing/discount-countdown-banner";

type PricingPageProps = {
  searchParams?:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>;
};

export default async function PricingPage({
  searchParams,
}: PricingPageProps = {}) {
  const resolvedSearchParams =
    searchParams instanceof Promise ? await searchParams : (searchParams ?? {});
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const userPlan = await getUserPlan(supabase, user.id);

  const promoParam = resolvedSearchParams.promo;
  const promoCode =
    typeof promoParam === "string" && promoParam.trim().length > 0
      ? promoParam.trim().slice(0, 64)
      : null;

  return (
    <>
      <DiscountCountdownBanner />
      <PricingPageClient
        currentPlan={userPlan.plan}
        subscriptionStatus={userPlan.subscriptionStatus}
        promoCode={promoCode}
        mode={
          resolvedSearchParams.onboarding === "complete"
            ? "post-onboarding"
            : resolvedSearchParams.onboarding === "1"
              ? "onboarding"
              : "default"
        }
      />
    </>
  );
}
