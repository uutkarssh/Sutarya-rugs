import { MessageCircle } from "lucide-react";

/**
 * Floating WhatsApp button (spec Section I).
 * Renders ONLY when a WhatsApp number is configured — from the admin setting
 * (Phase 6+) or the NEXT_PUBLIC_WHATSAPP_NUMBER env fallback. Never renders
 * a link to a made-up number.
 */
export function WhatsAppFloat({
  number,
  prefillMessage,
}: {
  number: string | null;
  prefillMessage?: string;
}) {
  if (!number || !/^\d{10,15}$/.test(number)) return null;

  const message = prefillMessage ?? "Hello Sutarya Rugs! I have a question.";
  const href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      // Mobile: sits safely ABOVE the bottom navigation (including iOS
      // safe-area); desktop: classic bottom-right corner. The storefront
      // footer carries matching bottom padding so this button can never
      // permanently cover page content (everything can scroll above it).
      className="fixed right-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-40 flex size-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-105 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 lg:bottom-6"
    >
      <MessageCircle className="size-6" aria-hidden="true" />
    </a>
  );
}
