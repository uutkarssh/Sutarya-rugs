import type { Metadata } from "next";

import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create your Sutarya Rugs account.",
  robots: { index: false },
};

export default function SignupPage() {
  return <SignupForm />;
}
