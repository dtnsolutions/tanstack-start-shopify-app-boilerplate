import { createFileRoute } from '@tanstack/react-router'
import { SHOP_QUERY } from '~/graphql/admin/queries'
import { proxyMiddleware } from '~/utils/middleware/proxy-middleware'
import { handleProxyError } from '~/utils/shopify/proxy'

/**
 * Per-app App Proxy endpoint: /api/proxy/<appId>/<subpath>
 *
 * The middleware parses <appId> from the path and verifies the proxy HMAC with
 * that app's secret. Example: returns shop data via the Admin API.
 */
export const Route = createFileRoute('/api/proxy/$appId/$')({
  server: {
    middleware: [proxyMiddleware],
    handlers: {
      GET: async ({ context }) => {
        try {
          const { admin } = context

          const shopResponse = await admin.request(SHOP_QUERY)

          return Response.json(shopResponse.data)
        } catch (error) {
          return handleProxyError(error, context)
        }
      },
    },
  },
})
