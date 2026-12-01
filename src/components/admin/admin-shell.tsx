"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronRight,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  PanelsTopLeft,
  Receipt,
  Settings,
  ShoppingCart,
  Star,
  Tag,
  Users,
  Newspaper,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { confirmLeaveIfUnsaved } from "@/lib/unsaved-changes";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/collections", label: "Collections", icon: PanelsTopLeft },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/enquiries", label: "Enquiries", icon: MessageSquareText },
  { href: "/admin/reviews", label: "Reviews", icon: Star },
  { href: "/admin/coupons", label: "Coupons", icon: Tag },
  { href: "/admin/blog", label: "Blog", icon: Newspaper },
  { href: "/admin/pages", label: "Pages", icon: Receipt },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const router = useRouter();

  return (
    <nav aria-label="Admin sections" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {NAV.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            // Sidebar navigation REPLACES the history entry instead of pushing
            // a new one — moving between admin sections never piles up history,
            // so the browser Back button cannot walk back into the public site
            // one admin page at a time (spec: exits are Logout / View store).
            onClick={(e) => {
              // Unsaved-changes guard: leaving a dirty form (e.g. a half
              // edited product) must be a conscious choice.
              if (!confirmLeaveIfUnsaved()) return;
              e.preventDefault();
              router.replace(item.href);
              onNavigate?.();
            }}
            aria-current={active ? "page" : undefined}
            className={
              "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60 " +
              (active ? "bg-primary text-primary-foreground" : "text-foreground/75 hover:bg-secondary/70 hover:text-foreground")
            }
          >
            <item.icon className="size-4 shrink-0" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Breadcrumbs({ pathname }: { pathname: string }) {
  const segments = pathname.replace(/^\/admin\/?/, "").split("/").filter(Boolean);
  const crumbs = [{ href: "/admin", label: "Admin" }];
  let acc = "/admin";
  for (const segment of segments) {
    acc = `${acc}/${segment}`;
    crumbs.push({ href: acc, label: segment === "new" ? "New" : segment.length > 12 ? `${segment.slice(0, 10)}…` : segment });
  }
  return (
    <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
      {crumbs.map((crumb, i) => (
        <React.Fragment key={crumb.href}>
          {i > 0 && <ChevronRight className="size-3" aria-hidden="true" />}
          {i < crumbs.length - 1 ? (
            <Link href={crumb.href} className="capitalize hover:underline underline-offset-4">
              {crumb.label}
            </Link>
          ) : (
            <span aria-current="page" className="capitalize text-foreground">
              {crumb.label}
            </span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

/** Collapsible sidebar (desktop) + drawer (mobile) + topbar + breadcrumbs. */
export function AdminShell({
  children,
  adminName,
  adminEmail,
}: {
  children: React.ReactNode;
  adminName: string;
  adminEmail: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);

  // Latest admin path — used by the popstate guard to keep the admin inside
  // /admin after a Back press. Updated in an effect (not during render) so
  // the ref write never races a concurrent render.
  const adminPathRef = React.useRef(pathname);
  React.useEffect(() => {
    if (pathname.startsWith("/admin")) {
      adminPathRef.current = pathname;
    }
  }, [pathname]);

  // Back-button trap: the only exits from /admin are the Sign out button and
  // the "View store" link. On mount we push one extra history entry (the
  // guard entry), so a Back press lands on the previous /admin entry of this
  // same document — a popstate we CAN intercept. When popstate ever reports
  // a path outside /admin, we replace right back into the last admin page.
  //
  // Limits (inherent to the platform, cannot be worked around):
  //   - If /admin was opened as a fresh page load and the previous history
  //     entry belongs to a DIFFERENT site/document, Back is a cross-document
  //     navigation — popstate never fires and the browser leaves. No web app
  //     can block that without beforeunload prompts (which we deliberately
  //     don't use).
  //   - Long-press Back / the browser's history dropdown lets the user jump
  //     several entries at once, skipping the guard entry.
  //   - After Sign out, a stale /admin entry may remain in history; pressing
  //     Back into it just 404s (no session cookie — middleware layer 1).
  React.useEffect(() => {
    if ((history.state as { srAdminGuard?: boolean } | null)?.srAdminGuard) return; // already guarded
    history.pushState({ srAdminGuard: true }, "", window.location.href);

    const onPopState = () => {
      if (!window.location.pathname.startsWith("/admin")) {
        const target = adminPathRef.current.startsWith("/admin") ? adminPathRef.current : "/admin";
        router.replace(target);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [router]);

  // Close the mobile drawer on navigation (render-time adjust pattern).
  const [lastPathname, setLastPathname] = React.useState(pathname);
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setMobileOpen(false);
  }

  async function logout() {
    if (!confirmLeaveIfUnsaved("You have unsaved changes. Sign out anyway?")) return;
    try {
      const { signOutAction } = await import("@/lib/appwrite/auth-actions");
      await signOutAction();
    } catch {
      // Appwrite not configured — still leave the admin area locally.
    }
    toast.success("Signed out");
    // Explicit exit #1: push (not replace) so the admin pages stay behind in
    // history but are dead without a session (middleware 404s them).
    router.push("/");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside
        className={
          "hidden shrink-0 flex-col border-r border-border bg-card lg:flex " +
          (collapsed ? "w-[76px]" : "w-64")
        }
      >
        <div className="flex h-16 items-center gap-2 border-b border-border px-4">
          <Link href="/admin" className="font-display font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-sm">
            {collapsed ? (
              <span>S.</span>
            ) : (
              <>
                Sutarya <span className="text-terracotta">Admin</span>
              </>
            )}
          </Link>
        </div>
        <div className={collapsed ? "[&_*]:justify-center" : ""}>
          <NavLinks pathname={pathname} />
        </div>
        <div className="border-t border-border p-3">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <Menu className="size-4" aria-hidden="true" />
            {!collapsed && "Collapse"}
          </Button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-card shadow-lg animate-in slide-in-from-left duration-200">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <span className="font-display font-semibold">Sutarya Admin</span>
              <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <NavLinks pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-4 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="size-5" aria-hidden="true" />
          </Button>
          <Breadcrumbs pathname={pathname} />
          <div className="ml-auto flex items-center gap-2">
            {/* Explicit exit #2: the public storefront, in a new tab (always
                labelled — visible on phones too, not icon-only). */}
            <Button asChild variant="ghost" size="sm">
              <Link href="/" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
                View store
              </Link>
            </Button>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">{adminName}</p>
              <p className="text-xs leading-tight text-muted-foreground">{adminEmail}</p>
            </div>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
