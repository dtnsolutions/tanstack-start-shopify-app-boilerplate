/**
 * CLI to register (or update) a Shopify custom app in the database.
 *
 * The client secret is encrypted at rest (AES-256-GCM) — never stored plaintext.
 * Requires DATABASE_URL and APP_ENCRYPTION_KEY (loaded from .env below).
 *
 * Usage:
 *   pnpm app:add --appId=hoover-ae --name="Hoover AE" \
 *     --key=<client_id> --secret=<client_secret> \
 *     --scopes=read_products,write_orders
 */
import process from 'node:process'
import { eq } from 'drizzle-orm'

// Load .env BEFORE importing the db module — the Pool is constructed from
// process.env at import time, so env must be populated first. `db` and the
// crypto/schema modules are therefore imported dynamically below.
try {
  process.loadEnvFile('.env')
} catch {
  // .env is optional if the environment is already populated
}

const { db } = await import('../src/db')
const { shopifyAppsTable } = await import('../src/db/schema')
const { encrypt } = await import('../src/utils/crypto.server')

function parseArgs(argv: Array<string>): Record<string, string> {
  const out: Record<string, string> = {}

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]

    if (!arg.startsWith('--')) {
      continue
    }

    const eqIndex = arg.indexOf('=')

    if (eqIndex !== -1) {
      out[arg.slice(2, eqIndex)] = arg.slice(eqIndex + 1)
    } else {
      const key = arg.slice(2)
      const next = argv[i + 1]

      if (next && !next.startsWith('--')) {
        out[key] = next
        i++
      } else {
        out[key] = 'true'
      }
    }
  }

  return out
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const { appId, name, key, secret, scopes } = args

  const missing = ['appId', 'key', 'secret', 'scopes'].filter(k => !args[k])

  if (missing.length) {
    console.error(`Missing required flags: ${missing.join(', ')}`)
    console.error(
      'Usage: pnpm app:add --appId=slug --name="Name" --key=CLIENT_ID --secret=CLIENT_SECRET --scopes=read_products,write_orders'
    )
    process.exit(1)
  }

  const [existing] = await db
    .select({ id: shopifyAppsTable.id })
    .from(shopifyAppsTable)
    .where(eq(shopifyAppsTable.appId, appId))
    .limit(1)

  const values = {
    appId,
    name: name ?? appId,
    apiKey: key,
    apiSecretEnc: encrypt(secret),
    scopes,
    active: true,
  }

  await db
    .insert(shopifyAppsTable)
    .values(values)
    .onConflictDoUpdate({
      target: shopifyAppsTable.appId,
      set: {
        name: values.name,
        apiKey: values.apiKey,
        apiSecretEnc: values.apiSecretEnc,
        scopes: values.scopes,
        active: true,
      },
    })

  console.log(
    `${existing ? 'Updated' : 'Created'} app "${appId}" (scopes: ${scopes})`
  )
  process.exit(0)
}

main().catch(error => {
  console.error('Failed to add app:', error)
  process.exit(1)
})
