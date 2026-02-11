import { redirect } from "next/navigation";

/**
 * Open Beta: pricing page redirects to billing.
 * All users receive the Open Beta plan automatically.
 */
export default function PricingPage() {
  redirect("/settings/billing");
}
