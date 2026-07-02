import { createFileRoute } from '@tanstack/react-router'
import { webhookMiddleware } from '~/utils/middleware/webhook-middleware'

/**
 * Per-app webhook endpoint: /api/webhooks/<appId>/<topic>
 *
 * The middleware parses <appId> from the path and verifies the HMAC with that
 * app's secret. The actual topic is read from the Shopify headers, so a single
 * splat route handles every subscription (app/uninstalled, GDPR compliance,
 * and any custom topic). Register each app's webhooks against this path.
 */
export const Route = createFileRoute('/api/webhooks/$appId/$')({
  server: {
    middleware: [webhookMiddleware],
    handlers: {
      POST: async ({ context }) => {
        if (context.isDuplicate) {
          return new Response('OK', { status: 200 })
        }

        await context.queueForProcessing()

        return new Response('OK', { status: 200 })
      },
    },
  },
})
