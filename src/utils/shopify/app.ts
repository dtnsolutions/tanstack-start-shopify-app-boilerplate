import { webApiAdapterInitialized } from '@shopify/shopify-api/adapters/web-api'
import { ApiVersion, shopifyApi } from '@shopify/shopify-api'
import { and, eq } from 'drizzle-orm'
import { db } from '~/db'
import { shopifyAppsTable } from '~/db/schema'
import { decrypt } from '~/utils/crypto.server'

if (!webApiAdapterInitialized) {
  throw new Error('Web API adapter not initialized')
}

export const apiVersion = ApiVersion.January26

export type ShopifyInstance = ReturnType<typeof shopifyApi>

type CacheEntry = {
  instance: ShopifyInstance
  ts: number
}

/**
 * Cache resolved Shopify API instances per app to avoid a DB lookup + secret
 * decryption on every request. TTL keeps stale credentials from lingering for
 * more than a few minutes after a secret rotation; call invalidateShopify()
 * for an immediate refresh.
 */
const cache = new Map<string, CacheEntry>()
const CACHE_TTL_MS = 5 * 60 * 1000

function buildInstance(cfg: {
  apiKey: string
  apiSecretEnc: string
  scopes: string
}): ShopifyInstance {
  return shopifyApi({
    apiVersion,
    apiKey: cfg.apiKey,
    apiSecretKey: decrypt(cfg.apiSecretEnc),
    scopes: cfg.scopes.split(',').map(s => s.trim()).filter(Boolean),
    hostName: process.env.SHOPIFY_APP_URL!.split('//')[1],
    isEmbeddedApp: true,
    future: {
      expiringOfflineAccessTokens: true,
      customerAddressDefaultFix: true,
      unstable_managedPricingSupport: true,
    },
  })
}

/**
 * Load the active app config for `appId` (client_id / decrypted client_secret /
 * scopes) as a configured Shopify API instance. Throws a 404 Response when the
 * app is unknown or inactive.
 */
export async function getShopify(appId: string): Promise<ShopifyInstance> {
  const hit = cache.get(appId)

  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return hit.instance
  }

  const [cfg] = await db
    .select({
      apiKey: shopifyAppsTable.apiKey,
      apiSecretEnc: shopifyAppsTable.apiSecretEnc,
      scopes: shopifyAppsTable.scopes,
    })
    .from(shopifyAppsTable)
    .where(
      and(eq(shopifyAppsTable.appId, appId), eq(shopifyAppsTable.active, true))
    )
    .limit(1)

  if (!cfg) {
    throw new Response('Unknown app', { status: 404 })
  }

  const instance = buildInstance(cfg)
  cache.set(appId, { instance, ts: Date.now() })

  return instance
}

/**
 * Look up an app's public API key (client_id) without touching the secret.
 * Used to inject the correct `shopify-api-key` meta for App Bridge.
 */
export async function getApiKey(appId: string): Promise<string> {
  const [cfg] = await db
    .select({ apiKey: shopifyAppsTable.apiKey })
    .from(shopifyAppsTable)
    .where(
      and(eq(shopifyAppsTable.appId, appId), eq(shopifyAppsTable.active, true))
    )
    .limit(1)

  if (!cfg) {
    throw new Response('Unknown app', { status: 404 })
  }

  return cfg.apiKey
}

/**
 * Drop a cached instance so the next request rebuilds it from the database.
 * Call after rotating a secret or toggling an app active/inactive.
 */
export function invalidateShopify(appId: string): void {
  cache.delete(appId)
}
