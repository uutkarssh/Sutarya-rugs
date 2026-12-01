import type { Metadata } from "next";

/** The cart is private/user-specific — excluded from indexing (Fix request 2 §6.3). */
export const metadata: Metadata = {
  title: "Your bag",
  robots: { index: false },
};

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
