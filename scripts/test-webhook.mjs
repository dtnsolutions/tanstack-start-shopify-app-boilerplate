/**
 * Manually POST a signed webhook to a local app endpoint — proves each app
 * validates HMAC with its own secret.
 *
 * Usage:
 *   node scripts/test-webhook.mjs <appId> <clientSecret> [topicPath]
 *
 * Examples:
 *   node scripts/test-webhook.mjs app-a supersecret_a               # → 200 (valid)
 *   node scripts/test-webhook.mjs app-b supersecret_a               # → 401 (wrong secret)
 *
 * Env: BASE_URL (default http://localhost:8080)
 */
import crypto from 'node:crypto'

const [, , appId, secret, topicPath = 'app/uninstalled'] = process.argv
const baseUrl = process.env.BASE_URL ?? 'http://localhost:8080'

if (!appId || !secret) {
  console.error(
    'Usage: node scripts/test-webhook.mjs <appId> <clientSecret> [topicPath]'
  )
  process.exit(1)
}

const body = JSON.stringify({ shop_domain: 'test.myshopify.com' })
const hmac = crypto
  .createHmac('sha256', secret)
  .update(body, 'utf8')
  .digest('base64')

const res = await fetch(`${baseUrl}/api/webhooks/${appId}/${topicPath}`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    // Shopify's real webhook UA — allowlisted by the bot-detection middleware.
    'user-agent': 'Shopify-Captain-Hook',
    'x-shopify-topic': topicPath,
    'x-shopify-shop-domain': 'test.myshopify.com',
    'x-shopify-api-version': '2026-01',
    'x-shopify-hmac-sha256': hmac,
    'x-shopify-webhook-id': 'test-' + crypto.randomUUID(),
    'x-shopify-event-id': 'evt-' + crypto.randomUUID(),
  },
  body,
})

console.log(`${appId} (secret len ${secret.length}) → HTTP ${res.status}`)
