import { describe, expect, it } from 'vitest';
import { INITIAL_ADMIN_USERNAME, PASSWORD_MIN_LENGTH, ADMIN_SESSION_HOURS, ADMIN_IDLE_MINUTES, RATE_LIMIT_ATTEMPTS, hashPassword, verifyPassword, passwordValid, sessionLive, tokenDigest, randomToken } from './security';
import { filterRecords } from './catalog';

describe('Independent platform administrator rules',()=>{
 it('uses Admin001 as the initial username',()=>expect(INITIAL_ADMIN_USERNAME).toBe('Admin001'));
 it('requires a new strong password',()=>{expect(PASSWORD_MIN_LENGTH).toBe(12);expect(passwordValid('short')).toBe(false);expect(passwordValid('test-only-passphrase')).toBe(true)});
 it('hashes passwords with salt and verifies without plaintext storage',async()=>{
  const hash=await hashPassword('test-only-passphrase');
  expect(hash).not.toContain('test-only-passphrase');
  expect(hash).not.toBe(await hashPassword('test-only-passphrase'));
  expect(await verifyPassword('test-only-passphrase',hash)).toBe(true);
  expect(await verifyPassword('wrong-password',hash)).toBe(false);
 });
 it('limits sessions to eight hours and 15 minutes idle',()=>{expect(ADMIN_SESSION_HOURS).toBe(8);expect(ADMIN_IDLE_MINUTES).toBe(15);const now=Date.parse('2026-12-01T22:00:00Z');expect(sessionLive('2026-12-01T23:00:00Z','2026-12-01T21:46:00Z',now)).toBe(true);expect(sessionLive('2026-12-01T23:00:00Z','2026-12-01T21:45:00Z',now)).toBe(false);expect(sessionLive('2026-12-01T21:59:00Z','2026-12-01T21:59:00Z',now)).toBe(false)});
 it('uses five attempts per IP rate-limit window',()=>expect(RATE_LIMIT_ATTEMPTS).toBe(5));
 it('stores only a digest of a high-entropy session token',async()=>{const token=randomToken();expect(token).toMatch(/^[a-f0-9]{64}$/);expect(await tokenDigest(token)).not.toBe(token);expect(await tokenDigest(token)).toBe(await tokenDigest(token))});
 it('filters records by the chosen organisation, not membership',()=>expect(filterRecords([{id:'1',org_id:'org-a',number:'INV-1'},{id:'2',org_id:'org-b',number:'INV-2'}],'INV','org-b')).toEqual([{id:'2',org_id:'org-b',number:'INV-2'}]));
});