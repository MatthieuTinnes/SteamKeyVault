import { describe, it, expect } from 'vitest'
import {
  getDefaultKdfParams,
  generateSalt,
  generateMasterKeyBytes,
  generateRecoveryPhrase,
  encryptValue,
  decryptValue,
  wrapMasterKey,
  unwrapMasterKey,
  deriveKeyFromPassword,
  deriveShareSecret,
  shareSecretToHash,
  shareSecretFromHash,
} from '../crypto'

describe('getDefaultKdfParams', () => {
  it('returns correct default KDF parameters', () => {
    const params = getDefaultKdfParams()
    expect(params.iterations).toBe(310000)
    expect(params.hash).toBe('SHA-256')
  })
})

describe('generateSalt', () => {
  it('returns a non-empty base64 string', () => {
    const salt = generateSalt()
    expect(typeof salt).toBe('string')
    expect(salt.length).toBeGreaterThan(0)
  })

  it('returns different values on successive calls', () => {
    const s1 = generateSalt()
    const s2 = generateSalt()
    expect(s1).not.toBe(s2)
  })

  it('respects a custom byte length', () => {
    const salt32 = generateSalt(32)
    const decoded = atob(salt32)
    expect(decoded.length).toBe(32)
  })
})

describe('generateMasterKeyBytes', () => {
  it('returns a Uint8Array of 32 bytes', () => {
    const key = generateMasterKeyBytes()
    expect(key).toBeInstanceOf(Uint8Array)
    expect(key.length).toBe(32)
  })

  it('returns different values on successive calls', () => {
    const k1 = generateMasterKeyBytes()
    const k2 = generateMasterKeyBytes()
    expect(k1).not.toEqual(k2)
  })
})

describe('generateRecoveryPhrase', () => {
  it('generates a 12-word phrase by default', () => {
    const phrase = generateRecoveryPhrase(12)
    const words = phrase.trim().split(' ')
    expect(words.length).toBe(12)
  })

  it('generates a 24-word phrase', () => {
    const phrase = generateRecoveryPhrase(24)
    const words = phrase.trim().split(' ')
    expect(words.length).toBe(24)
  })

  it('throws for an unsupported word count', () => {
    expect(() => generateRecoveryPhrase(18 as any)).toThrow(
      'Recovery phrase must be 12 or 24 words',
    )
  })
})

describe('encryptValue / decryptValue', () => {
  it('round-trips a plaintext value', async () => {
    const masterKeyBytes = generateMasterKeyBytes()
    const plaintext = 'MY-STEAM-KEY-ABCDE'

    const encrypted = await encryptValue(plaintext, masterKeyBytes)
    expect(encrypted).not.toBe(plaintext)
    expect(encrypted.startsWith('v1.')).toBe(true)

    const decrypted = await decryptValue(encrypted, masterKeyBytes)
    expect(decrypted).toBe(plaintext)
  })

  it('returns empty string unchanged (encryptValue)', async () => {
    const masterKeyBytes = generateMasterKeyBytes()
    const result = await encryptValue('', masterKeyBytes)
    expect(result).toBe('')
  })

  it('returns non-envelope value unchanged (decryptValue)', async () => {
    const masterKeyBytes = generateMasterKeyBytes()
    const plain = 'not-encrypted'
    const result = await decryptValue(plain, masterKeyBytes)
    expect(result).toBe(plain)
  })

  it('produces different ciphertexts for the same plaintext (random IV)', async () => {
    const masterKeyBytes = generateMasterKeyBytes()
    const c1 = await encryptValue('same-key', masterKeyBytes)
    const c2 = await encryptValue('same-key', masterKeyBytes)
    expect(c1).not.toBe(c2)
  })

  it('throws when decrypting with a wrong master key', async () => {
    const masterKeyBytes = generateMasterKeyBytes()
    const wrongKey = generateMasterKeyBytes()
    const encrypted = await encryptValue('secret', masterKeyBytes)
    await expect(decryptValue(encrypted, wrongKey)).rejects.toThrow()
  })
})

describe('wrapMasterKey / unwrapMasterKey', () => {
  it('round-trips the master key bytes via PBKDF2-derived wrapping key', async () => {
    const masterKeyBytes = generateMasterKeyBytes()
    const salt = generateSalt()
    const params = getDefaultKdfParams()
    const wrappingKey = await deriveKeyFromPassword('correct-horse-battery', salt, params)

    const envelope = await wrapMasterKey(masterKeyBytes, wrappingKey)
    expect(envelope.startsWith('v1.')).toBe(true)

    const unwrapped = await unwrapMasterKey(envelope, wrappingKey)
    expect(unwrapped).toEqual(masterKeyBytes)
  })

  it('throws when unwrapping with the wrong wrapping key', async () => {
    const masterKeyBytes = generateMasterKeyBytes()
    const salt = generateSalt()
    const params = getDefaultKdfParams()
    const wrappingKey = await deriveKeyFromPassword('correct-horse', salt, params)
    const wrongKey = await deriveKeyFromPassword('wrong-horse', salt, params)

    const envelope = await wrapMasterKey(masterKeyBytes, wrappingKey)
    await expect(unwrapMasterKey(envelope, wrongKey)).rejects.toThrow()
  })
})

describe('share secret', () => {
  it('is stable for a key, and differs between keys and vaults', async () => {
    const masterKeyBytes = generateMasterKeyBytes()
    const secret = await deriveShareSecret(masterKeyBytes, 1)

    expect(secret.length).toBe(32)
    expect(secret).not.toEqual(masterKeyBytes)
    expect(await deriveShareSecret(masterKeyBytes, 1)).toEqual(secret)
    expect(await deriveShareSecret(masterKeyBytes, 2)).not.toEqual(secret)
    expect(await deriveShareSecret(generateMasterKeyBytes(), 1)).not.toEqual(secret)
  })

  it('round-trips through a URL-safe fragment', () => {
    // 0xfb and 0xff give `+` and `/` in plain base64
    const secret = new Uint8Array(32).map((_, i) => (i % 2 ? 0xff : 0xfb))
    const hash = shareSecretToHash(secret)

    expect(hash).toMatch(/^#[A-Za-z0-9_-]{43}$/)
    expect(shareSecretFromHash(hash)).toEqual(secret)
  })

  it('rejects a missing, truncated or malformed fragment', () => {
    const hash = shareSecretToHash(generateMasterKeyBytes())
    for (const invalid of ['', '#', hash.slice(0, -1), hash.slice(0, 20), `${hash}abcd`, '#not base64!']) {
      expect(shareSecretFromHash(invalid)).toBeNull()
    }
  })
})
