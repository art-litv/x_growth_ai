import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  canAccessApiPath,
  canAccessDashboardPath,
  getDefaultContentSourcesPath,
  getDefaultDashboardPath,
} from "@/lib/organization/access";
import { getOrganizationContextForUser } from "@/lib/organization/server";
import { isPlanName } from "@/lib/plans/limits";
import { createServiceClient } from "@/lib/supabase/server";
import { ensureUserAndOrganizationAccess } from "@/lib/organization/service";

export async function updateSession(request: NextRequest) {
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
  const isApiRoute = request.nextUrl.pathname.startsWith("/api");

  // Block suspended users from all API routes
  if (isApiRoute && user) {
    const organizationContext = await getOrganizationContextForUser(user.id);
    if (!canAccessApiPath(request.nextUrl.pathname, organizationContext.capabilities)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: apiUserData } = await supabase
      .from("users")
      .select("is_suspended")
      .eq("id", user.id)
      .single();

    if (apiUserData?.is_suspended) {
      return NextResponse.json(
        { error: "Account suspended" },
        { status: 403 },
      );
    }

    // API routes handle their own auth beyond suspension check
    return supabaseResponse;
  }

  // Cron routes require a shared secret
  const isCronRoute = request.nextUrl.pathname.startsWith("/api/cron");
  if (isCronRoute) {
    const cronSecret = request.headers.get("x-cron-secret");
    if (!process.env.CRON_SECRET || cronSecret !== process.env.CRON_SECRET) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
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
      .select("onboarding_completed, is_admin, subscription_plan")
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
      const currentPlan = isPlanName(userData.subscription_plan)
        ? userData.subscription_plan
        : "basic";
      const requiresSubscription = currentPlan === "basic";
      const isPricingPage = request.nextUrl.pathname.startsWith("/pricing");
      const isOnboardingPage = request.nextUrl.pathname.startsWith("/onboarding");

      if (requiresSubscription && !isPricingPage) {
        const url = request.nextUrl.clone();
        url.pathname = "/pricing";
        url.searchParams.set("onboarding", "1");
        return NextResponse.redirect(url);
      }

      if (!requiresSubscription && !isOnboardingPage && !isPricingPage) {
        const url = request.nextUrl.clone();
        url.pathname = "/onboarding";
        return NextResponse.redirect(url);
      }
    }

    const organizationContext = await getOrganizationContextForUser(user.id);
    if (
      !request.nextUrl.pathname.startsWith("/onboarding") &&
      !request.nextUrl.pathname.startsWith("/pricing") &&
      !request.nextUrl.pathname.startsWith("/beta-expired") &&
      !canAccessDashboardPath(
        request.nextUrl.pathname,
        organizationContext.capabilities,
      )
    ) {
      const url = request.nextUrl.clone();
      url.pathname = request.nextUrl.pathname.startsWith("/content-sources")
        ? getDefaultContentSourcesPath(organizationContext.capabilities)
        : getDefaultDashboardPath(organizationContext.capabilities);
      return NextResponse.redirect(url);
    }

    // Check admin access for /admin routes
    if (request.nextUrl.pathname.startsWith("/admin") && !userData?.is_admin) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }
  }

  // Redirect authenticated users away from login and signup
  if (
    user &&
    (request.nextUrl.pathname === "/login" ||
      request.nextUrl.pathname === "/signup")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // Mobile redirect: send mobile users directly to reply-guy before any page renders
  if (user && !isPublicRoute && !isApiRoute) {
    const ua = request.headers.get("user-agent") ?? "";
    const isMobile = /Android.*Mobile|iPhone|iPod|IEMobile|Opera Mini/i.test(ua);
    const pathname = request.nextUrl.pathname;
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
