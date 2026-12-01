import { scryptAsync } from '@noble/hashes/scrypt.js';

export const INITIAL_ADMIN_USERNAME = 'Admin001';
export const ADMIN_SESSION_HOURS = 8;
export const ADMIN_IDLE_MINUTES = 15;
export const PASSWORD_MIN_LENGTH = 12;
export const RATE_LIMIT_ATTEMPTS = 5;

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const randomToken = () => toHex(crypto.getRandomValues(new Uint8Array(32)));
export async function tokenDigest(token: string) {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}
export function passwordValid(password: string) {
  return password.length >= PASSWORD_MIN_LENGTH && password.length <= 128;
}
export async function hashPassword(password: string) {
  const salt = randomToken();
  const hash = await scryptAsync(password, salt, { N: 16384, r: 8, p: 5, dkLen: 32 });
  return `scrypt-v1$${salt}$${toHex(hash)}`;
}
export async function verifyPassword(password: string, encoded: string) {
  const [version, salt, expected] = encoded.split('$');
  if (version !== 'scrypt-v1' || !salt || !expected || expected.length !== 64) return false;
  const actual = toHex(await scryptAsync(password, salt, { N: 16384, r: 8, p: 5, dkLen: 32 }));
  let mismatch = 0;
  for (let i = 0; i < 64; i++) mismatch |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}

export function sessionLive(expiresAt: string, lastSeen: string, now = Date.now()) {
  return Date.parse(expiresAt) > now && Date.parse(lastSeen) > now - ADMIN_IDLE_MINUTES * 60_000;
}
