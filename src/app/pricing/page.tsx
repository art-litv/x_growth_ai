import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getUserPlan } from "@/lib/plans/limits";
import { PricingPageClient } from "@/components/pricing/pricing-page-client";

export default async function PricingPage() {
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
    />
  );
}
