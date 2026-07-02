import { boolean, index, integer, pgTable, text } from 'drizzle-orm/pg-core'
import { timestamps } from './common'

/**
 * Multi-app registry.
 *
 * Each row is one Shopify custom app (one store = one app in this deployment
 * model). Config lives in the database instead of env vars so a new app can be
 * added without redeploying. The client secret is stored ENCRYPTED at rest
 * (AES-256-GCM) — see ~/utils/crypto.server. `appId` is a short, stable slug
 * used in every route (e.g. "hoover-ae") to select the right credentials.
 */
export const shopifyAppsTable = pgTable(
  'shopify_app',
  {
    id: integer().notNull().primaryKey().generatedAlwaysAsIdentity(),
    appId: text('app_id').notNull().unique(),
    name: text().notNull(),
    apiKey: text('api_key').notNull(), // client_id (not sensitive)
    apiSecretEnc: text('api_secret_enc').notNull(), // client_secret, encrypted
    scopes: text().notNull(), // "read_products,write_orders"
    active: boolean().default(true).notNull(),

    ...timestamps,
  },
  table => [index('shopify_app_app_id_idx').on(table.appId)]
)

export type SelectShopifyApp = typeof shopifyAppsTable.$inferSelect
