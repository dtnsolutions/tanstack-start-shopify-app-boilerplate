import {
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'
import type { OnlineAccessInfo } from '@shopify/shopify-api'

/**
 * Sessions are scoped per app: the same shop domain could (in theory) be served
 * by more than one of our apps, and Shopify session ids collide across apps
 * (offline sessions are `offline_<shop>`). The composite primary key
 * (appId, shop) keeps each app's session isolated. `id` stays as the raw
 * Shopify session id for reconstructing the Session object.
 */
export const sessionsTable = pgTable(
  'session',
  {
    id: text().notNull(),
    appId: text('app_id').notNull(),
    shop: text().notNull(),
    state: text().notNull(),
    isOnline: boolean('is_online').default(false).notNull(),
    scope: text(),
    expires: timestamp({ mode: 'date' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    refreshTokenExpires: timestamp('refresh_token_expires', { mode: 'date' }),
    onlineAccessInfo: jsonb('online_access_info').$type<OnlineAccessInfo>(),
  },
  table => [
    primaryKey({ columns: [table.appId, table.shop] }),
    index('session_shop_idx').on(table.shop),
    index('session_app_id_idx').on(table.appId),
  ]
)

export type SelectSession = typeof sessionsTable.$inferSelect
