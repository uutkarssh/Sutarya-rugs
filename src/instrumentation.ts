/**
 * Next.js instrumentation hook (runs on the SERVER for every request error,
 * both in dev and in production). This is the server-side counterpart of the
 * client error.tsx: it logs the error, its route and — critically — the
 * error digest Next.js generates, so a digest seen in the browser can be
 * matched to the full stack trace in the Vercel/production server logs.
 */
export function onRequestError(
  err: unknown,
  request: { path: string; method: string; headers: Record<string, string | undefined> },
  context: { routerKind: string; routePath: string; routeType: string; revalidateReason?: string },
) {
  const digest = (err as { digest?: string } | null)?.digest;
  console.error(
    `[sutarya] server error${digest ? ` (digest: ${digest})` : ""} — ${request.method} ${request.path}` +
      ` [${context.routerKind} ${context.routeType} ${context.routePath}]`,
    err,
  );
}
