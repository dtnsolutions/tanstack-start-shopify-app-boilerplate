import { createMiddleware } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import logger from '~/utils/logger'
import {
  createAdminApiGraphqlClient,
  getOfflineSessionWithShop,
  getSessionToken,
  getShopFromRequest,
  respondToInvalidSessionToken,
} from '~/utils/shopify/auth'
import { getShopify } from '~/utils/shopify/app'

/**
 * Authenticates an embedded request for a specific app.
 *
 * `appId` is supplied by the calling server function (derived from the
 * `/app/$appId` route params) and selects which app's credentials to use for
 * decoding the session token and exchanging it for an offline access token.
 */
export const authMiddleware = createMiddleware({ type: 'function' })
  .inputValidator((data: { appId: string }) => data)
  .server(async ({ next, data }) => {
    const { appId } = data
    const request = getRequest()
    const shop = getShopFromRequest(request)

    try {
      const encodedSessionToken = getSessionToken(request)

      if (!encodedSessionToken) {
        logger.debug('[auth] No session token found', {
          type: 'auth',
          appId,
          shop,
        })

        respondToInvalidSessionToken(request, appId)
      }

      const shopify = await getShopify(appId)

      let decodedSessionToken

      try {
        decodedSessionToken =
          await shopify.session.decodeSessionToken(encodedSessionToken)
      } catch (error) {
        logger.debug('[auth] Failed to decode session token', {
          type: 'auth',
          appId,
          shop,
          error: error instanceof Error ? error.message : 'Unknown error',
        })
        respondToInvalidSessionToken(request, appId)
      }

      const dest = new URL(decodedSessionToken.dest)
      const shopDomain = dest.hostname
      const result = await getOfflineSessionWithShop(appId, shopDomain, {
        sessionToken: encodedSessionToken,
      })

      if (!result) {
        respondToInvalidSessionToken(request, appId)
      }

      const { session, shop: shopData } = result

      return next({
        context: {
          appId,
          session,
          shop: shopData,
          admin: createAdminApiGraphqlClient(session, shopify),
        },
      })
    } catch (error) {
      // Re-throw Response objects (from respondToInvalidSessionToken, etc.)
      if (error instanceof Response) {
        throw error
      }

      // Re-throw redirect objects
      if (error && typeof error === 'object' && 'to' in error) {
        throw error
      }

      logger.error('[auth] Middleware error', {
        type: 'auth',
        appId,
        shop,
        error: error instanceof Error ? error.message : 'Unknown error',
      })

      throw error
    }
  })
