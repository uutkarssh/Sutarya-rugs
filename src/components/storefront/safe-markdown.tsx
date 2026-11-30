import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Safe markdown rendering (spec Section L).
 *
 * react-markdown renders to React elements and does NOT parse raw HTML by
 * default — embedded <script>/<img onerror> in markdown stays inert text.
 * URLs are passed through the default urlTransform, which strips
 * javascript: schemes. No dangerouslySetInnerHTML anywhere in this app's
 * markdown path.
 */
export function SafeMarkdown({ children }: { children: string }) {
  return (
    <div className="max-w-none space-y-4 text-sm leading-relaxed text-foreground/90 sm:text-base [&_a]:text-terracotta [&_a]:underline-offset-4 [&_a]:hover:underline [&_blockquote]:border-l-2 [&_blockquote]:border-terracotta/50 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_h1]:font-display [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:font-display [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:font-display [&_h3]:mt-4 [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_p]:my-3">
      <Markdown remarkPlugins={[remarkGfm]}>{children}</Markdown>
    </div>
  );
}
