import { createFileRoute } from '@tanstack/react-router'

/**
 * Landing route at `/`. The embedded app itself is served per-app under
 * `/app/$appId` (that is the App URL configured in each custom app). This page
 * is intentionally unauthenticated — there is no single app to authenticate at
 * the root.
 */
export const Route = createFileRoute('/')({
  component: HomeComponent,
})

function HomeComponent() {
  return (
    <s-page heading="Shopify App">
      <s-section>
        <s-heading>Multi-app boilerplate</s-heading>
        <s-paragraph>
          This server hosts multiple Shopify custom apps. Open an app from its
          Shopify admin — each is served under /app/&lt;appId&gt;.
        </s-paragraph>
      </s-section>
    </s-page>
  )
}
