import { createDummyHash, hashPassword, verifyPassword } from './password.js';

describe('password', () => {
  it('AC-9: verifies the right password and rejects a wrong one', async () => {
    const hash = await hashPassword('test-only-correct-pw');
    expect(await verifyPassword(hash, 'test-only-correct-pw')).toBe(true);
    expect(await verifyPassword(hash, 'test-only-wrong-pw')).toBe(false);
  });

  it('AC-9: the dummy hash has the same parameters as a real hash and matches nothing', async () => {
    const real = await hashPassword('test-only-correct-pw');
    const dummy = await createDummyHash();
    const parameters = (hash: string) => hash.split('$').slice(0, 4).join('$');
    expect(parameters(dummy)).toBe(parameters(real));
    expect(parameters(dummy)).toBe('$argon2id$v=19$m=65536,t=3,p=4');
    expect(await verifyPassword(dummy, 'test-only-correct-pw')).toBe(false);
    expect(await verifyPassword(dummy, '')).toBe(false);
  });

  it('AC-9: a malformed stored hash is a failed verification, not an error', async () => {
    expect(await verifyPassword('not-a-hash', 'test-only-correct-pw')).toBe(
      false,
    );
  });
});
