import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { authMiddleware } from '~/utils/middleware/auth-middleware'
import { getApiKey } from '~/utils/shopify/app'

/**
 * Embedded admin entry point, scoped to a single app via the `$appId` slug.
 *
 * The loader authenticates the request (token exchange) and returns the app's
 * public API key so `head()` can inject the correct `shopify-api-key` meta for
 * App Bridge — this is per-app, so it lives here rather than in __root.
 */
const appLoader = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const apiKey = await getApiKey(context.appId)

    return {
      apiKey,
      session: context.session,
      shop: context.shop,
    }
  })

export const Route = createFileRoute('/app/$appId')({
  loader: ({ params }) => appLoader({ data: { appId: params.appId } }),
  head: ({ loaderData }) => ({
    meta: loaderData?.apiKey
      ? [{ name: 'shopify-api-key', content: loaderData.apiKey }]
      : [],
  }),
  component: AppComponent,
})

function AppComponent() {
  const { shop } = Route.useLoaderData()

  return (
    <s-page heading="Home">
      <s-section>
        <s-heading>Welcome{shop?.name ? `, ${shop.name}` : ''}</s-heading>
        <s-paragraph>Embedded app for {shop?.domain}</s-paragraph>
      </s-section>
    </s-page>
  )
}
