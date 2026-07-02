import { createFileRoute } from '@tanstack/react-router'
import { eq } from 'drizzle-orm'
import { db } from '~/db'
import { shopifyAppsTable } from '~/db/schema'
import { getShopify } from '~/utils/shopify/app'
import logger from '~/utils/logger'

/**
 * Health check: verifies DB connectivity and that every active app's config
 * loads (i.e. its secret decrypts and an instance can be built). Never returns
 * secrets — only app slugs and a per-app ok/failed flag.
 */
export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const apps = await db
            .select({ appId: shopifyAppsTable.appId })
            .from(shopifyAppsTable)
            .where(eq(shopifyAppsTable.active, true))

          const checks = await Promise.all(
            apps.map(async ({ appId }) => {
              try {
                await getShopify(appId)
                return { appId, ok: true }
              } catch {
                return { appId, ok: false }
              }
            })
          )

          const allOk = checks.every(c => c.ok)

          return Response.json(
            { status: allOk ? 'ok' : 'degraded', apps: checks },
            { status: allOk ? 200 : 503 }
          )
        } catch (error) {
          logger.error('[health] Health check failed', {
            type: 'health',
            error: error instanceof Error ? error.message : 'Unknown error',
          })

          return Response.json({ status: 'error' }, { status: 500 })
        }
      },
    },
  },
})
