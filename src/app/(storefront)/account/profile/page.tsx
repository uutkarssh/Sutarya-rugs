import type { Metadata } from "next";

import { getSessionUser } from "@/lib/auth/session";
import { ProfileForm } from "@/components/storefront/profile-form";

export const metadata: Metadata = { title: "Your profile", robots: { index: false } };

export default async function AccountProfilePage() {
  const user = await getSessionUser();
  if (!user) return null;

  return (
    <div className="max-w-lg space-y-6">
      <ProfileForm initialName={user.name ?? ""} initialPhone={user.phone ?? ""} email={user.email} />
      <p className="rounded-card border border-border/60 bg-card p-4 text-xs text-muted-foreground">
        Your email ({user.email}) is managed by your sign-in provider. To change it, use “Forgot password” or your Google account settings.
      </p>
    </div>
  );
}
