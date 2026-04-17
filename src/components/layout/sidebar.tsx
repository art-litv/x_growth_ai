"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  MessageSquare,
  Settings,
  LogOut,
  HelpCircle,
  ArrowLeftRight,
  PenTool,
  ChevronDown,
  BookSearch,
  FlaskConical,
  Brain,
  Shield,
  CreditCard,
  BadgeCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { StreakStatus } from "@/components/streak-status";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SidebarSkeleton } from "@/components/ui/sidebar-skeleton";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { getClientOrganizationContext } from "@/lib/organization/client";
import type {
  OrganizationCapabilities,
  OrganizationRole,
} from "@/lib/organization/access";
import {
  canShowAdvancedOnboardingSidebarButton,
  canShowSidebarItem,
  canShowRestrictedSidebarItem,
  getSidebarAccountLabel,
} from "@/lib/organization/sidebar";
import { OPEN_FEEDBACK_WIDGET_EVENT } from "@/components/feedback-widget";
import {
  readAdminImpersonationMetaFromCookieString,
  type AdminImpersonationMeta,
} from "@/lib/admin/impersonation";
import { toast } from "sonner";
import {
  useAdvancedOnboarding,
  type AdvancedOnboardingTargetId,
} from "@/components/advanced-onboarding/advanced-onboarding-provider";

type NavChild = {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

type NavItem =
  | {
      name: string;
      href: string;
      icon: React.ComponentType<{ className?: string }>;
      children?: never;
    }
  | {
      name: string;
      icon: React.ComponentType<{ className?: string }>;
      children: NavChild[];
      href?: never;
    };

const navigation: NavItem[] = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Reply Guy", href: "/reply-guy/new-posts", icon: MessageSquare },
  { name: "Content Machine", href: "/categories", icon: PenTool },
  {
    name: "Content Sources",
    href: "/content-sources/authors",
    icon: BookSearch,
  },
  { name: "Agentic Research", href: "/x-agent", icon: Brain },
  { name: "Post Analyzer", href: "/post-analyzer", icon: FlaskConical },
  { name: "My Subscription", href: "/settings/billing", icon: CreditCard },
  { name: "Settings", href: "/settings", icon: Settings },
];

function getNavTargetId(item: NavItem): AdvancedOnboardingTargetId | null {
  if ("children" in item) {
    return null;
  }

  if (item.href === "/content-sources/authors") {
    return "sidebar-content-sources";
  }

  if (item.href === "/reply-guy/new-posts") {
    return "sidebar-reply-guy";
  }

  if (item.href === "/categories") {
    return "sidebar-content-machine";
  }

  return null;
}

interface UserInfo {
  fullName: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  subscriptionPlan: string;
  subscriptionStatus:
    | "inactive"
    | "active"
    | "trialing"
    | "past_due"
    | "canceled"
    | "unpaid"
    | "incomplete"
    | "incomplete_expired"
    | "paused";
  subscriptionPeriodEnd: string | null;
  organizationRole: OrganizationRole;
  isBlueVerified: boolean;
  capabilities: OrganizationCapabilities | null;
}

const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [forceCollapsed, setForceCollapsed] = useState(false);
  const [isLoadingPermissions, setIsLoadingPermissions] = useState(true);
  const [impersonation, setImpersonation] =
    useState<AdminImpersonationMeta | null>(null);
  const [isReturningToAdmin, setIsReturningToAdmin] = useState(false);
  const [onboardingPopoverOpen, setOnboardingPopoverOpen] = useState(false);
  const advancedOnboarding = useAdvancedOnboarding();

  // lg breakpoint = 1024px — force collapse when viewport is md..lg
  useEffect(() => {
    setCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true");
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px) and (max-width: 1279px)");
    const handler = (e: MediaQueryListEvent | MediaQueryList) =>
      setForceCollapsed(e.matches);
    handler(mq);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    setImpersonation(
      readAdminImpersonationMetaFromCookieString(document.cookie),
    );
  }, []);

  const isCollapsed = forceCollapsed || collapsed;

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      return next;
    });
  };

  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const fullName =
            user.user_metadata?.full_name ||
            user.email?.split("@")[0] ||
            "User";
          const avatarUrl = user.user_metadata?.avatar_url || null;

          const { data: userData } = await supabase
            .from("users")
            .select("is_admin, is_blue_verified")
            .eq("id", user.id)
            .single();

          const organizationContext =
            await getClientOrganizationContext().catch(() => null);

          setUserInfo({
            fullName,
            avatarUrl,
            isAdmin: userData?.is_admin || false,
            subscriptionPlan: organizationContext?.workspacePlan || "basic",
            subscriptionStatus:
              organizationContext?.workspaceSubscriptionStatus || "inactive",
            subscriptionPeriodEnd:
              organizationContext?.workspaceSubscriptionPeriodEnd || null,
            organizationRole: organizationContext?.role || "owner",
            isBlueVerified: userData?.is_blue_verified || false,
            capabilities: organizationContext?.capabilities ?? null,
          });
        }
      } finally {
        setIsLoadingPermissions(false);
      }
    };
    fetchUserInfo();
  }, [supabase]);

  const getInitials = (name: string) => {
    return name.charAt(0).toUpperCase();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const toggleGroup = (groupName: string) => {
    setExpandedGroups((prev) =>
      prev.includes(groupName)
        ? prev.filter((g) => g !== groupName)
        : [...prev, groupName],
    );
  };

  const openHelp = () => {
    window.dispatchEvent(new Event(OPEN_FEEDBACK_WIDGET_EVENT));
  };

  const handleReturnToAdmin = async () => {
    if (isReturningToAdmin) {
      return;
    }

    setIsReturningToAdmin(true);
    try {
      const response = await fetch("/api/impersonation/stop", {
        method: "POST",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || "Failed to restore admin session");
        setIsReturningToAdmin(false);
        return;
      }

      window.location.href = data.next || "/admin/users";
    } catch {
      toast.error("Failed to restore admin session");
      setIsReturningToAdmin(false);
    }
  };

  const isGroupActive = (children: (typeof navigation)[2]["children"]) => {
    return children?.some(
      (child) =>
        pathname === child.href || pathname.startsWith(child.href + "/"),
    );
  };

  const isItemActive = (item: NavItem) => {
    if ("children" in item && item.children) {
      return isGroupActive(item.children);
    }
    return (
      pathname === item.href ||
      (item.href?.includes("/content-sources") &&
        pathname.startsWith("/content-sources")) ||
      (item.href?.includes("/reply-guy") &&
        pathname.startsWith("/reply-guy")) ||
      (item.href?.includes("/post-analyzer") &&
        pathname.startsWith("/post-analyzer")) ||
      (item.href?.includes("/x-agent") && pathname.startsWith("/x-agent"))
    );
  };

  const renderNavItem = (item: (typeof navigation)[number]) => {
    if ("children" in item && item.children) {
      const isExpanded = expandedGroups.includes(item.name);
      const isActive = isGroupActive(item.children);

      return (
        <div key={item.name}>
          <button
            onClick={() => toggleGroup(item.name)}
            className={cn(
              "w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer",
              isActive
                ? "text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <span className="flex items-center gap-3">
              <item.icon className="h-5 w-5" />
              {item.name}
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform",
                isExpanded && "rotate-180",
              )}
            />
          </button>
          {isExpanded && (
            <div className="ml-4 mt-1 space-y-1">
              {item.children.map((child) => {
                const isChildActive =
                  pathname === child.href ||
                  pathname.startsWith(child.href + "/");
                return (
                  <Link
                    key={child.name}
                    href={child.href}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                      isChildActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    )}
                  >
                    <child.icon className="h-4 w-4" />
                    {child.name}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const onboardingTargetId = getNavTargetId(item);
    const isActive = isItemActive(item);
    return (
      <Link
        key={item.name}
        href={item.href!}
        ref={(element) => {
          if (!onboardingTargetId) {
            return;
          }

          advancedOnboarding.registerTarget(onboardingTargetId, element);
        }}
        onClick={() => {
          if (onboardingTargetId) {
            advancedOnboarding.handleTargetClick(onboardingTargetId);
          }
        }}
        className={cn(
          "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
          onboardingTargetId &&
            advancedOnboarding.isTargetActive(onboardingTargetId) &&
            "relative z-[70]",
          isActive
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )}
      >
        <item.icon className="h-5 w-5" />
        {item.name}
      </Link>
    );
  };

  const renderCollapsedNavItem = (item: (typeof navigation)[number]) => {
    const href =
      "children" in item && item.children ? item.children[0].href : item.href!;
    const onboardingTargetId = getNavTargetId(item);
    const isActive = isItemActive(item);

    return (
      <Tooltip key={item.name}>
        <TooltipTrigger asChild>
          <Link
            href={href}
            ref={(element) => {
              if (!onboardingTargetId) {
                return;
              }

              advancedOnboarding.registerTarget(onboardingTargetId, element);
            }}
            onClick={() => {
              if (onboardingTargetId) {
                advancedOnboarding.handleTargetClick(onboardingTargetId);
              }
            }}
            className={cn(
              "flex items-center justify-center p-3 rounded-lg transition-colors",
              onboardingTargetId &&
                advancedOnboarding.isTargetActive(onboardingTargetId) &&
                "relative z-[70]",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <item.icon className="h-5 w-5" />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">{item.name}</TooltipContent>
      </Tooltip>
    );
  };

  const hasRestrictedFallback = Boolean(userInfo && !userInfo.capabilities);
  const visibleNavigation = userInfo
    ? navigation.filter((item) =>
        hasRestrictedFallback
          ? canShowRestrictedSidebarItem(item.href ?? "")
          : canShowSidebarItem(item.href ?? "", userInfo.capabilities),
      )
    : [];

  if (userInfo?.capabilities?.canAccessOrganization) {
    visibleNavigation.splice(visibleNavigation.length - 2, 0, {
      name: "Organization",
      href: "/organization",
      icon: Shield,
    });
  }

  const isTrialing = userInfo?.subscriptionStatus === "trialing";
  const trialEndsLabel =
    isTrialing && userInfo?.subscriptionPeriodEnd
      ? `Free trial ends ${new Date(
          userInfo.subscriptionPeriodEnd,
        ).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        })}`
      : "Free trial";

  const onboardingCompleted = advancedOnboarding.allCompleted;
  const hasStartedOnboarding = advancedOnboarding.hasStartedOnboarding;
  const showOnboardingButton =
    advancedOnboarding.shouldShowSidebarButton &&
    canShowAdvancedOnboardingSidebarButton(userInfo?.subscriptionStatus);

  if (isLoadingPermissions) {
    return <SidebarSkeleton collapsed={isCollapsed} />;
  }

  return (
    <>
      {/* Desktop sidebar */}
      <div
        className={cn(
          "hidden md:flex flex-col h-full bg-card border-r transition-all duration-200",
          isCollapsed ? "w-16" : "w-64",
        )}
      >
        {/* User profile / avatar section */}
        {isCollapsed ? (
          <div className="px-2 pt-8 pb-4 flex flex-col items-center">
            <Tooltip>
              <TooltipTrigger asChild>
                <Avatar className="h-10 w-10 cursor-default">
                  <AvatarImage
                    src={userInfo?.avatarUrl || undefined}
                    alt={userInfo?.fullName}
                  />
                  <AvatarFallback className="bg-primary text-primary-foreground">
                    {userInfo ? getInitials(userInfo.fullName) : "U"}
                  </AvatarFallback>
                </Avatar>
              </TooltipTrigger>
              <TooltipContent side="right">
                <p className="font-semibold">{userInfo?.fullName || "User"}</p>
                <p className="text-xs opacity-75">
                  {getSidebarAccountLabel(
                    userInfo?.organizationRole ?? null,
                    userInfo?.subscriptionPlan ?? "basic",
                  )}
                </p>
                {impersonation && (
                  <p className="text-xs opacity-75">
                    Impersonating {impersonation.targetLabel}
                  </p>
                )}
                {isTrialing && (
                  <p className="text-xs opacity-75">{trialEndsLabel}</p>
                )}
              </TooltipContent>
            </Tooltip>
          </div>
        ) : (
          <div className="px-4 pt-8 pb-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarImage
                    src={userInfo?.avatarUrl || undefined}
                    alt={userInfo?.fullName}
                  />
                  <AvatarFallback className="bg-primary text-primary-foreground">
                    {userInfo ? getInitials(userInfo.fullName) : "U"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold truncate max-w-[140px] flex items-center gap-1">
                    {userInfo?.fullName || "User"}
                    {userInfo?.isBlueVerified && (
                      <BadgeCheck className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {getSidebarAccountLabel(
                      userInfo?.organizationRole ?? null,
                      userInfo?.subscriptionPlan ?? "basic",
                    )}
                  </span>
                  {impersonation && (
                    <div className="mt-2 flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                      >
                        Impersonating
                      </Badge>
                      <span className="text-[11px] text-muted-foreground truncate max-w-[120px]">
                        {impersonation.targetLabel}
                      </span>
                    </div>
                  )}
                  {isTrialing && (
                    <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                      {trialEndsLabel}
                    </span>
                  )}
                </div>
              </div>
              <StreakStatus />
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className={cn("flex-1 space-y-1", isCollapsed ? "px-2" : "px-3")}>
          {hasRestrictedFallback && !isCollapsed && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Limited access. Billing remains available while workspace access
              is restricted. You can still manage billing, review account
              settings, or contact support.
            </div>
          )}
          {isCollapsed
            ? visibleNavigation.map((item) => renderCollapsedNavItem(item))
            : visibleNavigation.map((item) => renderNavItem(item))}
          {showOnboardingButton && (
            <div className="mt-2 border-t pt-2">
              <div
                className={cn(isCollapsed ? "flex justify-center" : "block")}
              >
                <Popover
                  open={onboardingCompleted ? false : onboardingPopoverOpen}
                  onOpenChange={setOnboardingPopoverOpen}
                >
                  <PopoverTrigger asChild>
                    <Button
                      ref={(element) =>
                        advancedOnboarding.registerTarget(
                          "sidebar-onboarding",
                          element,
                        )
                      }
                      variant="ghost"
                      disabled={onboardingCompleted}
                      className={cn(
                        isCollapsed
                          ? "h-10 w-10 rounded-lg p-0 text-foreground/90 hover:bg-accent hover:text-foreground"
                          : "w-full justify-start gap-3 rounded-lg px-3 py-2 text-sm font-medium text-foreground/90 hover:bg-accent hover:text-foreground",
                        advancedOnboarding.isTargetActive(
                          "sidebar-onboarding",
                        ) && "relative z-[70]",
                      )}
                    >
                      <Sparkles className="h-4 w-4 text-yellow-500" />
                      {!isCollapsed && (
                        <span
                          className={cn(onboardingCompleted && "line-through")}
                        >
                          Onboarding
                        </span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="bottom"
                    align={isCollapsed ? "center" : "start"}
                    className="w-64 space-y-3 p-3"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">
                        {hasStartedOnboarding
                          ? "Continue onboarding?"
                          : "Start onboarding?"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {hasStartedOnboarding
                          ? "You can continue where you left off or reset the onboarding."
                          : "This will guide you through the core setup steps in the app."}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          setOnboardingPopoverOpen(false);
                          advancedOnboarding.startOnboarding();
                        }}
                      >
                        {hasStartedOnboarding ? "Continue" : "Start"}
                      </Button>
                      {hasStartedOnboarding ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => {
                            setOnboardingPopoverOpen(false);
                            advancedOnboarding.resetOnboarding();
                          }}
                        >
                          Reset
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => {
                            setOnboardingPopoverOpen(false);
                            advancedOnboarding.skipOnboarding();
                          }}
                        >
                          Skip
                        </Button>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          )}
        </nav>

        {/* Admin link */}
        {userInfo?.isAdmin && (
          <div className={cn(isCollapsed ? "px-2 pb-2" : "px-3 pb-2")}>
            {isCollapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/admin"
                    className={cn(
                      "flex items-center justify-center p-3 rounded-lg transition-colors",
                      pathname.startsWith("/admin")
                        ? "bg-destructive text-destructive-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    )}
                  >
                    <Shield className="h-5 w-5" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">Admin Panel</TooltipContent>
              </Tooltip>
            ) : (
              <Link
                href="/admin"
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                  pathname.startsWith("/admin")
                    ? "bg-destructive text-destructive-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )}
              >
                <Shield className="h-5 w-5" />
                Admin Panel
              </Link>
            )}
          </div>
        )}

        {/* Desktop sidebar footer */}
        <div className={cn(isCollapsed ? "p-2" : "p-3")}>
          {!forceCollapsed && (
            <div
              className={cn(
                "mb-1 flex",
                isCollapsed ? "justify-center" : "justify-end",
              )}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    onClick={toggleCollapsed}
                  >
                    {isCollapsed ? (
                      <PanelLeftOpen className="h-4 w-4" />
                    ) : (
                      <PanelLeftClose className="h-4 w-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                </TooltipContent>
              </Tooltip>
            </div>
          )}
          <div className="border-t pt-1 mt-1 space-y-1">
            {isCollapsed ? (
              <>
                {impersonation && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="w-full"
                        onClick={handleReturnToAdmin}
                        disabled={isReturningToAdmin}
                      >
                        <ArrowLeftRight className="h-5 w-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      {isReturningToAdmin
                        ? "Restoring admin session..."
                        : "Back to Admin"}
                    </TooltipContent>
                  </Tooltip>
                )}
                {hasRestrictedFallback && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="w-full"
                        onClick={openHelp}
                      >
                        <HelpCircle className="h-5 w-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      Help &amp; Feedback
                    </TooltipContent>
                  </Tooltip>
                )}
                <div className="flex justify-center py-2">
                  <ThemeToggle />
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="w-full"
                      onClick={handleLogout}
                    >
                      <LogOut className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Logout</TooltipContent>
                </Tooltip>
              </>
            ) : (
              <>
                {impersonation && (
                  <Button
                    variant="ghost"
                    className="w-full justify-start px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
                    onClick={handleReturnToAdmin}
                    disabled={isReturningToAdmin}
                  >
                    <ArrowLeftRight className="h-4 w-4 mr-3" />
                    {isReturningToAdmin ? "Returning..." : "Back to Admin"}
                  </Button>
                )}
                {hasRestrictedFallback && (
                  <Button
                    variant="ghost"
                    className="w-full justify-start px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
                    onClick={openHelp}
                  >
                    <HelpCircle className="h-4 w-4 mr-3" />
                    Help &amp; Feedback
                  </Button>
                )}
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-sm text-muted-foreground">Theme</span>
                  <ThemeToggle />
                </div>
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-3"
                  onClick={handleLogout}
                >
                  <LogOut className="h-5 w-5" />
                  Logout
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
