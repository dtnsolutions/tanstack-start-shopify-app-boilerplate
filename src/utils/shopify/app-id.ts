/**
 * Extract the app slug that immediately follows a known resource segment in a
 * request pathname. Request-type middleware only receives `request`/`pathname`
 * (no route params), so webhook/proxy routes carry the appId in the URL and we
 * parse it here.
 *
 * e.g. getAppIdFromPathname('/api/webhooks/hoover-ae/app-uninstalled', 'webhooks')
 *      => 'hoover-ae'
 */
export function getAppIdFromPathname(
  pathname: string,
  resource: 'webhooks' | 'proxy'
): string | null {
  const segments = pathname.split('/').filter(Boolean)
  const idx = segments.indexOf(resource)

  if (idx === -1) {
    return null
  }

  return segments[idx + 1] ?? null
}
