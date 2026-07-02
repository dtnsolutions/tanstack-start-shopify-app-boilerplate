import { createMiddleware } from '@tanstack/react-start'
import type { WebhookJobData } from '~/utils/webhooks/queue'
import logger from '~/utils/logger'
import { getShopify } from '~/utils/shopify/app'
import { getAppIdFromPathname } from '~/utils/shopify/app-id'
import {
  getWebhookDelayHours,
  isWebhookProcessed,
  markWebhookProcessed,
} from '~/utils/webhooks/idempotency'
import { webhookQueue } from '~/utils/webhooks/queue'

export interface WebhookContext {
  appId: string
  eventId: string
  webhookId: string
  topic: string
  domain: string
  apiVersion: string
  subTopic?: string
  body: unknown
  triggeredAt: string | null
  receivedAt: string
  isDuplicate: boolean
  delayHours: number | null
  /**
   * Queue the webhook for background processing
   * Call this in the endpoint after any synchronous work
   */
  queueForProcessing: () => Promise<void>
}

/**
 * Webhook middleware that validates and provides context for webhook handlers.
 *
 * The `appId` is parsed from the route pathname (/api/webhooks/<appId>/<topic>)
 * so the HMAC signature is verified with the correct app's secret. Following
 * Shopify best practices:
 * - Uses X-Shopify-Event-Id for duplicate detection
 * - Provides delay information for late webhooks
 * - Offers queueForProcessing() for background execution
 */
export const webhookMiddleware = createMiddleware({ type: 'request' }).server(
  async ({ request, pathname, next }) => {
    const eventId = request.headers.get('x-shopify-event-id')
    const triggeredAt = request.headers.get('x-shopify-triggered-at')
    const receivedAt = new Date().toISOString()
    const appId = getAppIdFromPathname(pathname, 'webhooks')

    try {
      if (!appId) {
        logger.warn('[webhook] Missing appId in webhook path', {
          type: 'webhook',
          pathname,
        })

        throw new Response('Not found', { status: 404 })
      }

      const shopify = await getShopify(appId)
      const rawBody = await request.text()

      const validation = await shopify.webhooks.validate({
        rawBody,
        rawRequest: {
          method: request.method,
          url: request.url,
          headers: request.headers,
        },
      })

      if (!validation.valid) {
        logger.warn('[webhook] Invalid webhook signature', {
          type: 'webhook',
          appId,
          reason: validation.reason,
          domain: request.headers.get('x-shopify-shop-domain'),
        })

        throw new Response('Invalid webhook', { status: 401 })
      }

      const { topic, domain, apiVersion } = validation
      const subTopic = request.headers.get('x-shopify-sub-topic') ?? undefined
      const webhookIdFromHeader = request.headers.get('x-shopify-webhook-id')
      const webhookId =
        webhookIdFromHeader ??
        eventId ??
        `generated-${Date.now()}-${Math.random().toString(36).slice(2)}`

      // Use eventId for duplicate detection, fall back to webhookId
      const idempotencyKey = eventId ?? webhookId
      const isDuplicate = await isWebhookProcessed(idempotencyKey)
      const delayHours = getWebhookDelayHours(triggeredAt, topic, domain)
      const body = rawBody ? JSON.parse(rawBody) : undefined

      const context: WebhookContext = {
        appId,
        eventId: idempotencyKey,
        webhookId,
        topic,
        domain,
        apiVersion,
        subTopic,
        body,
        triggeredAt,
        receivedAt,
        isDuplicate,
        delayHours,
        queueForProcessing: async () => {
          if (isDuplicate) {
            logger.info('[webhook] Skipping queue - duplicate', {
              type: 'webhook',
              appId,
              eventId: idempotencyKey,
              topic,
              domain,
            })
            return
          }

          await markWebhookProcessed(idempotencyKey)

          const jobData: WebhookJobData = {
            appId,
            eventId: idempotencyKey,
            webhookId,
            topic,
            domain,
            apiVersion,
            subTopic,
            body,
            triggeredAt,
            receivedAt,
          }

          await webhookQueue.add(topic, jobData, {
            jobId: idempotencyKey,
          })

          logger.info('[webhook] Queued for processing', {
            type: 'webhook',
            appId,
            eventId: idempotencyKey,
            topic,
            domain,
          })
        },
      }

      return next({ context })
    } catch (error) {
      if (error instanceof Response) {
        throw error
      }

      logger.error('[webhook] Middleware error', {
        type: 'webhook',
        appId,
        eventId,
        domain: request.headers.get('x-shopify-shop-domain'),
        error: error instanceof Error ? error.message : 'Unknown error',
      })

      throw new Response('Error processing webhook', { status: 500 })
    }
  }
)
