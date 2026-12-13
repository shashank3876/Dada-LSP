import * as crypto from 'crypto';

const DEFAULT_DEV_KEY =
  'dada_dev_vault_master_key_replace_with_64_hex_chars_in_prod_ap_south_1';

function getTransientMasterKey(): Buffer {
  const rawKey = process.env.KYC_VAULT_MASTER_KEY || DEFAULT_DEV_KEY;
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, 'hex');
  }
  return crypto.scryptSync(rawKey, 'dada-advisory-transient-secret-salt-v1', 32);
}

/**
 * Encrypts transient PII (such as unmasked PAN during queued InCred submission)
 * using AES-256-GCM so raw secrets are never persisted in plaintext inside OutboxEvent.
 */
export function encryptTransientSecret(plaintext: string): string {
  const key = getTransientMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a transient secret previously encrypted with encryptTransientSecret.
 */
export function decryptTransientSecret(ciphertext: string): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted transient secret payload.');
  }
  const [ivHex, authTagHex, dataHex] = parts;
  const key = getTransientMasterKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
