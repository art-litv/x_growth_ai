import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  canAccessApiPath,
  canAccessDashboardPath,
  getDefaultContentSourcesPath,
  getDefaultDashboardPath,
} from "@/lib/organization/access";
import { getOrganizationContextForUser } from "@/lib/organization/server";
import { hasActiveSubscription } from "@/lib/plans/limits";
import { createServiceClient } from "@/lib/supabase/server";
import { ensureUserAndOrganizationAccess } from "@/lib/organization/service";

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const serviceSupabase = await createServiceClient();
    await ensureUserAndOrganizationAccess(serviceSupabase, user);
  }

  // Define public routes that don't require authentication
  const publicRoutes = [
    "/login",
    "/signup",
    "/auth/callback",
    "/organization/accept",
  ];
  const isPublicRoute = publicRoutes.some((route) =>
    request.nextUrl.pathname.startsWith(route),
  );

  // API routes handle their own authentication
  const isApiRoute = pathname.startsWith("/api");

  // Cron routes require the shared secret. This runs before the signed-in
  // user branch below, so a session alone never grants access; the only
  // session-based exception is an admin triggering a job from /admin/cron-jobs.
  const isCronRoute = pathname.startsWith("/api/cron");
  if (isCronRoute) {
    const cronSecret = request.headers.get("x-cron-secret");
    const authorization = request.headers.get("authorization");
    const expectedAuthorization = process.env.CRON_SECRET
      ? `Bearer ${process.env.CRON_SECRET}`
      : null;
    const hasCronSecret =
      !!process.env.CRON_SECRET &&
      (cronSecret === process.env.CRON_SECRET ||
        authorization === expectedAuthorization);

    if (hasCronSecret) {
      return supabaseResponse;
    }

    if (user) {
      const { data: cronUserData } = await supabase
        .from("users")
        .select("is_admin, is_suspended")
        .eq("id", user.id)
        .single();

      if (cronUserData?.is_admin && !cronUserData.is_suspended) {
        return supabaseResponse;
      }
    }

    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Block suspended users from all API routes
  if (isApiRoute && user) {
    const organizationContext = await getOrganizationContextForUser(user.id);
    if (!canAccessApiPath(pathname, organizationContext.capabilities)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const subscriptionExemptApiRoutes = [
      "/api/stripe/checkout",
      "/api/stripe/cancel-subscription",
      "/api/stripe/portal",
      "/api/stripe/sync-subscription",
      "/api/stripe/webhook",
      "/api/impersonation/stop",
      "/api/account/delete",
    ];
    const isSubscriptionExemptApiRoute = subscriptionExemptApiRoutes.some(
      (route) => pathname.startsWith(route),
    );

    const { data: apiUserData } = await supabase
      .from("users")
      .select("is_suspended, subscription_status, onboarding_completed")
      .eq("id", user.id)
      .single();

    if (apiUserData?.is_suspended) {
      return NextResponse.json(
        { error: "Account suspended" },
        { status: 403 },
      );
    }

    if (
      !isSubscriptionExemptApiRoute &&
      apiUserData?.onboarding_completed !== false &&
      !hasActiveSubscription(apiUserData?.subscription_status)
    ) {
      return NextResponse.json(
        { error: "Active subscription required" },
        { status: 402 },
      );
    }

    // API routes handle their own auth beyond suspension check
    return supabaseResponse;
  }

  // Let unauthenticated API requests through (webhooks, etc.)
  if (isApiRoute) {
    return supabaseResponse;
  }

  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Check if user needs onboarding
  if (user && !isPublicRoute) {
    const { data: userData, error } = await supabase
      .from("users")
      .select("onboarding_completed, is_admin, subscription_status")
      .eq("id", user.id)
      .single();

    // If user doesn't exist in users table, sign out and redirect to login
    if (error?.code === "PGRST116" || !userData) {
      await supabase.auth.signOut();
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }

    if (userData && !userData.onboarding_completed) {
      const isPricingPage = pathname.startsWith("/pricing");
      const isOnboardingPage = pathname.startsWith("/onboarding");

      if (!isOnboardingPage && !isPricingPage) {
        const url = request.nextUrl.clone();
        url.pathname = "/onboarding";
        return NextResponse.redirect(url);
      }
    }

    const isPricingPage = pathname.startsWith("/pricing");
    const isBillingPage = pathname.startsWith("/settings/billing");
    const isSettingsPage = pathname.startsWith("/settings");
    if (
      userData.onboarding_completed &&
      !hasActiveSubscription(userData.subscription_status) &&
      !isPricingPage &&
      !isBillingPage &&
      !isSettingsPage
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/pricing";
      url.searchParams.set("onboarding", "complete");
      return NextResponse.redirect(url);
    }

    const organizationContext = await getOrganizationContextForUser(user.id);
    if (
      !pathname.startsWith("/onboarding") &&
      !pathname.startsWith("/pricing") &&
      !pathname.startsWith("/beta-expired") &&
      !canAccessDashboardPath(
        pathname,
        organizationContext.capabilities,
      )
    ) {
      const url = request.nextUrl.clone();
      url.pathname = pathname.startsWith("/content-sources")
        ? getDefaultContentSourcesPath(organizationContext.capabilities)
        : getDefaultDashboardPath(organizationContext.capabilities);
      return NextResponse.redirect(url);
    }

    // Check admin access for /admin routes
    if (pathname.startsWith("/admin") && !userData?.is_admin) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }
  }

  // Redirect authenticated users away from login and signup
  if (
    user &&
    (pathname === "/login" || pathname === "/signup")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // Mobile redirect: send mobile users directly to reply-guy before any page renders
  if (user && !isPublicRoute && !isApiRoute) {
    const ua = request.headers.get("user-agent") ?? "";
    const isMobile = /Android.*Mobile|iPhone|iPod|IEMobile|Opera Mini/i.test(ua);
    const isMobileExcluded =
      pathname.startsWith("/reply-guy") ||
      pathname.startsWith("/onboarding") ||
      pathname.startsWith("/pricing") ||
      pathname.startsWith("/beta-expired");

    if (isMobile && !isMobileExcluded) {
      const url = request.nextUrl.clone();
      url.pathname = "/reply-guy/new-posts";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
