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
  PenTool,
  Menu,
  X,
  ChevronDown,
  BookSearch,
  FlaskConical,
  Shield,
  BadgePlus,
  BadgeCheck,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { StreakStatus } from "@/components/streak-status";
import { ThemeToggle } from "@/components/theme-toggle";
import { ThemeLogo } from "@/components/ui/theme-logo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";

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
  { name: "Post Analyzer", href: "/post-analyzer", icon: FlaskConical },
  { name: "My Open Beta", href: "/settings/billing", icon: BadgePlus },
  { name: "Settings", href: "/settings", icon: Settings },
];

interface UserInfo {
  fullName: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  subscriptionPlan: string;
  isBlueVerified: boolean;
}

const PLAN_LABELS: Record<string, string> = {
  open_beta: "Open Beta",
  basic: "Basic Plan",
  pro: "Pro Plan",
  max: "Max Plan",
};

const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [forceCollapsed, setForceCollapsed] = useState(false);

  // lg breakpoint = 1024px — force collapse when viewport is md..lg
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px) and (max-width: 1279px)");
    const handler = (e: MediaQueryListEvent | MediaQueryList) =>
      setForceCollapsed(e.matches);
    handler(mq);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    if (stored === "true") setCollapsed(true);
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const fullName =
          user.user_metadata?.full_name || user.email?.split("@")[0] || "User";
        const avatarUrl = user.user_metadata?.avatar_url || null;

        const { data: userData } = await supabase
          .from("users")
          .select("is_admin, subscription_plan, is_blue_verified")
          .eq("id", user.id)
          .single();

        setUserInfo({
          fullName,
          avatarUrl,
          isAdmin: userData?.is_admin || false,
          subscriptionPlan: userData?.subscription_plan || "open_beta",
          isBlueVerified: userData?.is_blue_verified || false,
        });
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

  const closeMobile = () => setMobileOpen(false);

  const toggleGroup = (groupName: string) => {
    setExpandedGroups((prev) =>
      prev.includes(groupName)
        ? prev.filter((g) => g !== groupName)
        : [...prev, groupName],
    );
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
        pathname.startsWith("/post-analyzer"))
    );
  };

  const renderNavItem = (
    item: (typeof navigation)[number],
    isMobile: boolean = false,
  ) => {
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
                    onClick={isMobile ? closeMobile : undefined}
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

    const isActive = isItemActive(item);
    return (
      <Link
        key={item.name}
        href={item.href!}
        onClick={isMobile ? closeMobile : undefined}
        className={cn(
          "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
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
      "children" in item && item.children
        ? item.children[0].href
        : item.href!;
    const isActive = isItemActive(item);

    return (
      <Tooltip key={item.name}>
        <TooltipTrigger asChild>
          <Link
            href={href}
            className={cn(
              "flex items-center justify-center p-3 rounded-lg transition-colors",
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

  const renderMobileNavItem = (item: (typeof navigation)[number]) => {
    if ("children" in item && item.children) {
      const isActive = isGroupActive(item.children);
      return (
        <Link
          key={item.name}
          href={item.children[0].href}
          className={cn(
            "flex items-center justify-center p-3 rounded-lg transition-colors",
            isActive
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
          title={item.name}
        >
          <item.icon className="h-5 w-5" />
        </Link>
      );
    }

    const isActive = isItemActive(item);
    return (
      <Link
        key={item.name}
        href={item.href!}
        className={cn(
          "flex items-center justify-center p-3 rounded-lg transition-colors",
          isActive
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )}
        title={item.name}
      >
        <item.icon className="h-5 w-5" />
      </Link>
    );
  };

  return (
    <>
      {/* Mobile collapsed sidebar - icons only */}
      <div className="md:hidden flex flex-col h-full w-16 bg-card border-r">
        <div className="p-2 flex flex-col items-center gap-1">
          <ThemeLogo iconOnly width={128} height={32} />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
        </div>
        <nav className="flex-1 px-2 space-y-1">
          {navigation.map((item) => renderMobileNavItem(item))}
        </nav>
        <div className="p-2 border-t space-y-1">
          <div className="flex justify-center py-2">
            <ThemeToggle />
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="w-full"
            onClick={handleLogout}
            title="Logout"
          >
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/50 z-40"
          onClick={closeMobile}
        />
      )}

      {/* Mobile drawer - absolutely positioned */}
      <div
        className={cn(
          "md:hidden fixed top-0 left-0 h-full w-64 bg-card border-r z-50 transform transition-transform duration-200 ease-in-out",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="px-3 py-3 flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={closeMobile}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        <div className="px-3 pb-3 flex items-center gap-3">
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
            <span className="text-sm font-semibold truncate max-w-[120px] flex items-center gap-1">
              {userInfo?.fullName || "User"}
              {userInfo?.isBlueVerified && (
                <BadgeCheck className="h-3.5 w-3.5 text-blue-500 shrink-0" />
              )}
            </span>
            <span className="text-xs text-muted-foreground">
              {PLAN_LABELS[userInfo?.subscriptionPlan ?? "open_beta"] ??
                "Open Beta"}
            </span>
          </div>
          <StreakStatus />
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {navigation.map((item) => renderNavItem(item, true))}
          {userInfo?.isAdmin && (
            <Link
              href="/admin"
              onClick={closeMobile}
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
        </nav>
        {/* Mobile drawer footer */}
        <div className="absolute bottom-0 left-0 right-0 p-3 bg-card">
          <div className="border-t pt-1 mt-1 space-y-1">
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
          </div>
        </div>
      </div>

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
                  {PLAN_LABELS[userInfo?.subscriptionPlan ?? "open_beta"] ??
                    "Open Beta"}
                </p>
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
                    {PLAN_LABELS[userInfo?.subscriptionPlan ?? "open_beta"] ??
                      "Open Beta"}
                  </span>
                </div>
              </div>
              <StreakStatus />
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className={cn("flex-1 space-y-1", isCollapsed ? "px-2" : "px-3")}>
          {isCollapsed
            ? navigation.map((item) => renderCollapsedNavItem(item))
            : navigation.map((item) => renderNavItem(item))}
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
          {/* Collapse toggle — above divider */}
          {!forceCollapsed && (
            <div className={cn("flex mb-1", isCollapsed ? "justify-center" : "justify-end")}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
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
