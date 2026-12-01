import type { Metadata } from "next";
import Link from "next/link";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapOrder, mapProfile } from "@/lib/appwrite/models";
import { isMerchantOrder } from "@/lib/orders-status";
import { formatPaise } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Customers" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminCustomersPage({ searchParams }: { searchParams: SearchParams }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const sp = await searchParams;
  const q = ((Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "").trim().toLowerCase();

  // Profiles + their orders; search and ranking run in memory (the store
  // scale is hundreds of customers — same approach as catalogue faceting).
  const [profileRows, orderRows] = await Promise.all([
    listRows(T.profiles, [Query.orderDesc("$createdAt")]),
    listRows(T.orders, [Query.orderDesc("$createdAt")]),
  ]);
  const profiles = profileRows.map(mapProfile);
  const orders = orderRows.map(mapOrder);

  const customers = profiles
    .filter((p) =>
      q === "" ||
      p.email.toLowerCase().includes(q) ||
      (p.name ?? "").toLowerCase().includes(q) ||
      (p.phone ?? "").includes(q),
    )
    .slice(0, 100)
    .map((p) => {
      const myOrders = orders.filter((o) => o.profileId === p.id);
      return { ...p, orders: myOrders };
    });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Customers</h1>
        <p className="text-sm text-muted-foreground">{customers.length} profiles (latest 100)</p>
      </div>

      <form className="flex flex-wrap gap-2" action="/admin/customers">
        <Input type="search" name="q" defaultValue={q} placeholder="Name, email or phone…" className="w-full sm:w-72" aria-label="Search customers" />
        <Button type="submit" variant="outline">Search</Button>
      </form>

      <div className="rounded-card border border-border/60 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Lifetime value</TableHead>
              <TableHead>Latest order</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.length === 0 && (
              <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No customers found.</TableCell></TableRow>
            )}
            {customers.map((customer) => {
              // Fix request 2 §2: customer order counts and lifetime value
              // count PAID orders only — abandoned checkouts never count.
              const paidOrders = customer.orders.filter(isMerchantOrder);
              const ltv = paidOrders.filter((o) => o.status !== "CANCELLED").reduce((sum, o) => sum + o.totalPaise, 0);
              const latest = paidOrders[0];
              return (
                <TableRow key={customer.id}>
                  <TableCell>
                    <span className="font-medium">{customer.name ?? "—"}</span>
                    <span className="block text-xs text-muted-foreground">{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</span>
                  </TableCell>
                  <TableCell>{customer.role === "ADMIN" ? <Badge variant="terracotta">Admin</Badge> : <Badge variant="secondary">Customer</Badge>}</TableCell>
                  <TableCell className="text-right">{paidOrders.length}</TableCell>
                  <TableCell className="text-right font-medium">{formatPaise(ltv)}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {latest ? (
                      <Link href={`/admin/orders?q=${encodeURIComponent(latest.orderNumber)}`} className="underline-offset-4 hover:underline">
                        {latest.orderNumber} · {latest.createdAt.toLocaleDateString("en-IN")}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
