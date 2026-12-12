import { describe, expect, it } from 'vitest';
import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from '../../src/auth/password.js';
import { generateSessionToken, hashSessionToken } from '../../src/auth/sessions.js';
import { likePattern } from '../../src/courses/repository.js';

describe('password hashing', () => {
  it('produces salted argon2id hashes that verify', async () => {
    const a = await hashPassword('correct-horse-battery');
    const b = await hashPassword('correct-horse-battery');
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword(a, 'correct-horse-battery')).toBe(true);
    expect(await verifyPassword(a, 'Correct-horse-battery')).toBe(false);
    expect(needsRehash(a)).toBe(false);
  });

  it('fails closed on a malformed hash', async () => {
    expect(await verifyPassword('not-a-hash', 'anything')).toBe(false);
  });

  it('flags weaker legacy parameters for rehash', async () => {
    const argon2 = (await import('argon2')).default;
    const weak = await argon2.hash('pw-1234567', { timeCost: 1, memoryCost: 8192 });
    expect(needsRehash(weak)).toBe(true);
  });

  it('dummy verification always fails', async () => {
    expect(await verifyAgainstDummy('dummy-password-for-timing-equalisation')).toBe(false);
  });
});

describe('session tokens', () => {
  it('are 256-bit, url-safe and unique', () => {
    const tokens = new Set(Array.from({ length: 100 }, generateSessionToken));
    expect(tokens.size).toBe(100);
    for (const t of tokens) expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('hash to a stable 32-byte digest', () => {
    const t = generateSessionToken();
    expect(hashSessionToken(t).equals(hashSessionToken(t))).toBe(true);
    expect(hashSessionToken(t)).toHaveLength(32);
  });
});

describe('likePattern', () => {
  it('escapes LIKE wildcards', () => {
    expect(likePattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });
});
