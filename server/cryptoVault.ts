import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const VAULT_ROOT = path.resolve(process.cwd(), '.secure_vault');
const DATASETS_DIR = path.resolve(VAULT_ROOT, 'datasets');
const KEYS_FILE = path.resolve(VAULT_ROOT, 'api_keys.enc.json');

// Process-scoped fallback key when DATA_ENCRYPTION_KEY is not set in environment.
// Never written to plaintext disk files.
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const KEY_SALT = 'clarion-aes256-gcm-v1';

interface EncryptedEnvelope {
  v: 1;
  alg: 'aes-256-gcm';
  keyMode?: 'persistent' | 'ephemeral';
  keyFingerprint?: string;
  iv: string;
  authTag: string;
  ciphertext: string;
  updatedAt: string;
}

function getDerivedKey(): Buffer {
  const secret = process.env.DATA_ENCRYPTION_KEY?.trim() || EPHEMERAL_FALLBACK_SECRET;
  return crypto.scryptSync(secret, KEY_SALT, 32);
}

export function ensureVaultDirs(): void {
  if (!fs.existsSync(VAULT_ROOT)) {
    fs.mkdirSync(VAULT_ROOT, { recursive: true, mode: 0o700 });
  }
  if (!fs.existsSync(DATASETS_DIR)) {
    fs.mkdirSync(DATASETS_DIR, { recursive: true, mode: 0o700 });
  }
}

function safeDatasetPath(datasetId: string): string {
  const sanitized = datasetId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!sanitized || sanitized !== datasetId) {
    throw new Error('Invalid dataset identifier');
  }
  const resolved = path.resolve(DATASETS_DIR, `${sanitized}.enc.json`);
  if (!resolved.startsWith(DATASETS_DIR + path.sep)) {
    throw new Error('Path traversal rejected');
  }
  return resolved;
}

export function getKeyFingerprint(): string {
  const key = getDerivedKey();
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

export function isPersistentKeyConfigured(): boolean {
  return Boolean(process.env.DATA_ENCRYPTION_KEY && process.env.DATA_ENCRYPTION_KEY.trim().length > 0);
}

export function computeSha256(payload: unknown): string {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function encryptObject<T>(data: T): EncryptedEnvelope {
  const key = getDerivedKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    v: 1,
    alg: 'aes-256-gcm',
    keyMode: isPersistentKeyConfigured() ? 'persistent' : 'ephemeral',
    keyFingerprint: getKeyFingerprint(),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
    updatedAt: new Date().toISOString(),
  };
}

export function decryptObject<T>(envelope: EncryptedEnvelope): T {
  const key = getDerivedKey();
  const iv = Buffer.from(envelope.iv, 'base64');
  const authTag = Buffer.from(envelope.authTag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted) as T;
}

export function pruneStaleEphemeralVaultEntries(): void {
  ensureVaultDirs();
  if (isPersistentKeyConfigured()) {
    return;
  }
  const currentFingerprint = getKeyFingerprint();

  for (const file of fs.readdirSync(DATASETS_DIR)) {
    if (!file.endsWith('.enc.json')) continue;
    const resolved = path.resolve(DATASETS_DIR, file);
    if (!resolved.startsWith(DATASETS_DIR + path.sep)) continue;
    try {
      const envelope = JSON.parse(fs.readFileSync(resolved, 'utf8')) as EncryptedEnvelope;
      const isEphemeralOrLegacy = !envelope.keyMode || envelope.keyMode === 'ephemeral';
      if (isEphemeralOrLegacy && envelope.keyFingerprint !== currentFingerprint) {
        fs.unlinkSync(resolved);
      }
    } catch {
      fs.unlinkSync(resolved);
    }
  }

  if (fs.existsSync(KEYS_FILE)) {
    try {
      const envelope = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8')) as EncryptedEnvelope;
      const isEphemeralOrLegacy = !envelope.keyMode || envelope.keyMode === 'ephemeral';
      if (isEphemeralOrLegacy && envelope.keyFingerprint !== currentFingerprint) {
        fs.unlinkSync(KEYS_FILE);
      }
    } catch {
      fs.unlinkSync(KEYS_FILE);
    }
  }
}

export function saveDatasetEncrypted<T>(datasetId: string, data: T): void {
  ensureVaultDirs();
  const target = safeDatasetPath(datasetId);
  const envelope = encryptObject(data);
  fs.writeFileSync(target, JSON.stringify(envelope), { mode: 0o600 });
}

export function loadDatasetEncrypted<T>(datasetId: string): T | null {
  ensureVaultDirs();
  const target = safeDatasetPath(datasetId);
  if (!fs.existsSync(target)) {
    return null;
  }
  const raw = fs.readFileSync(target, 'utf8');
  const envelope = JSON.parse(raw) as EncryptedEnvelope;
  return decryptObject<T>(envelope);
}

export function deleteDatasetEncrypted(datasetId: string): boolean {
  ensureVaultDirs();
  const target = safeDatasetPath(datasetId);
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
    return true;
  }
  return false;
}

export function listEncryptedDatasetIds(): string[] {
  ensureVaultDirs();
  return fs
    .readdirSync(DATASETS_DIR)
    .filter((f) => f.endsWith('.enc.json'))
    .map((f) => f.replace(/\.enc\.json$/, ''));
}

export function saveEncryptedKeyStore<T>(records: T): void {
  ensureVaultDirs();
  const resolved = path.resolve(VAULT_ROOT, 'api_keys.enc.json');
  if (!resolved.startsWith(VAULT_ROOT + path.sep)) {
    throw new Error('Invalid key store path');
  }
  const envelope = encryptObject(records);
  fs.writeFileSync(KEYS_FILE, JSON.stringify(envelope), { mode: 0o600 });
}

export function loadEncryptedKeyStore<T>(fallback: T): T {
  ensureVaultDirs();
  if (!fs.existsSync(KEYS_FILE)) {
    return fallback;
  }
  try {
    const raw = fs.readFileSync(KEYS_FILE, 'utf8');
    const envelope = JSON.parse(raw) as EncryptedEnvelope;
    return decryptObject<T>(envelope);
  } catch {
    return fallback;
  }
}
