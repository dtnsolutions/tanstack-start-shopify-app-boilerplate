import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto'

/**
 * AES-256-GCM encryption for app secrets at rest.
 *
 * The master key comes from APP_ENCRYPTION_KEY (32 bytes, base64-encoded).
 * Keep it in a secret manager — never commit it. Ciphertext is serialized as
 * `iv:authTag:cipher` (all base64) so it is self-describing and safe to store
 * in a single text column.
 *
 * Generate a key with:
 *   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 */

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12 // GCM standard nonce length
const KEY_LENGTH = 32 // AES-256

let cachedKey: Buffer | null = null

function getKey(): Buffer {
  if (cachedKey) {
    return cachedKey
  }

  const raw = process.env.APP_ENCRYPTION_KEY

  if (!raw) {
    throw new Error('APP_ENCRYPTION_KEY is not set')
  }

  const key = Buffer.from(raw, 'base64')

  if (key.length !== KEY_LENGTH) {
    throw new Error(
      `APP_ENCRYPTION_KEY must decode to ${KEY_LENGTH} bytes (got ${key.length}). ` +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"'
    )
  }

  cachedKey = key

  return key
}

export function encrypt(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, getKey(), iv)

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ])
  const authTag = cipher.getAuthTag()

  return [
    iv.toString('base64'),
    authTag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':')
}

export function decrypt(payload: string): string {
  const parts = payload.split(':')

  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format')
  }

  const [ivB64, authTagB64, cipherB64] = parts
  const iv = Buffer.from(ivB64, 'base64')
  const authTag = Buffer.from(authTagB64, 'base64')
  const encrypted = Buffer.from(cipherB64, 'base64')

  const decipher = createDecipheriv(ALGORITHM, getKey(), iv)
  decipher.setAuthTag(authTag)

  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ])

  return decrypted.toString('utf8')
}

/**
 * Constant-time comparison helper for secrets/tokens.
 */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)

  if (bufA.length !== bufB.length) {
    return false
  }

  return timingSafeEqual(bufA, bufB)
}
