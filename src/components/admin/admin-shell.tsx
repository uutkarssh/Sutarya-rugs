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
  return (
    <nav aria-label="Admin sections" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {NAV.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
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

  // Close the mobile drawer on navigation (render-time adjust pattern).
  const [lastPathname, setLastPathname] = React.useState(pathname);
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setMobileOpen(false);
  }

  async function logout() {
    try {
      const { getSupabaseBrowser } = await import("@/lib/supabase/browser");
      await getSupabaseBrowser().auth.signOut();
    } catch {
      // Supabase not configured — still leave the admin area locally.
    }
    toast.success("Signed out");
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
            <Button asChild variant="ghost" size="sm">
              <Link href="/" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">View store</span>
              </Link>
            </Button>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">{adminName}</p>
              <p className="text-xs leading-tight text-muted-foreground">{adminEmail}</p>
            </div>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
