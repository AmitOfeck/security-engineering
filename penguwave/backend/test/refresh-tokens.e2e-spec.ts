import type { INestApplication } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { RefreshToken } from '../src/sessions/refresh-token.entity.js';
import { RefreshTokenService } from '../src/sessions/refresh-token.service.js';
import { createTestApp } from './test-app.js';

const MINUTE = 60_000;

describe('Refresh-token sessions (e2e, real database)', () => {
  let app: INestApplication;
  let db: DataSource;
  let service: RefreshTokenService;
  let start: number;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
    service = app.get(RefreshTokenService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await db.getRepository(RefreshToken).clear();
    // Only Date is faked; the database driver keeps its real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    start = Date.now();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const at = (minutes: number) => vi.setSystemTime(start + minutes * MINUTE);
  const rows = () => db.getRepository(RefreshToken).find();

  async function rotated(token: string) {
    const result = await service.rotate(token);
    if (result.status !== 'rotated') {
      throw new Error(`expected rotation, got ${result.status}`);
    }
    return result;
  }

  it('AC-20: stores only a SHA-256 hash; the plain token is in no row', async () => {
    const { token } = await service.startSession('usr-002');
    const [row] = await rows();
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(await rows())).not.toContain(token);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('AC-17: rotation revokes the old token and issues a new one in the same session', async () => {
    const first = await service.startSession('usr-002');
    const second = await rotated(first.token);
    expect(second.token).not.toBe(first.token);
    expect(second.familyId).toBe(first.familyId);
    const all = await rows();
    expect(all).toHaveLength(2);
    expect(all.filter((r) => r.revokedAt === null)).toHaveLength(1);
  });

  it('AC-23: presenting a rotated token revokes the whole session', async () => {
    const first = await service.startSession('usr-002');
    const second = await rotated(first.token);
    expect(await service.rotate(first.token)).toEqual({
      status: 'reused',
      userId: 'usr-002',
      familyId: first.familyId,
    });
    expect(await service.rotate(second.token)).toMatchObject({
      status: 'reused',
    });
    expect(
      await db
        .getRepository(RefreshToken)
        .countBy({ familyId: first.familyId, revokedAt: IsNull() }),
    ).toBe(0);
    expect(await service.isSessionActive(first.familyId)).toBe(false);
  });

  it('AC-25: of two parallel rotations with the same token, exactly one succeeds', async () => {
    const { token, familyId } = await service.startSession('usr-002');
    const results = await Promise.all([
      service.rotate(token),
      service.rotate(token),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['reused', 'rotated']);
    // The server stays strict (D-62): the session is gone.
    expect(await service.isSessionActive(familyId)).toBe(false);
  });

  it('AC-17 (spec 4): revokeAllForUser ends every session of that user and no other', async () => {
    const first = await service.startSession('usr-002');
    const second = await service.startSession('usr-002');
    const other = await service.startSession('usr-003');
    await service.revokeAllForUser('usr-002');
    expect(await service.isSessionActive(first.familyId)).toBe(false);
    expect(await service.isSessionActive(second.familyId)).toBe(false);
    expect(await service.isSessionActive(other.familyId)).toBe(true);
    expect(
      await db
        .getRepository(RefreshToken)
        .countBy({ userId: 'usr-002', revokedAt: IsNull() }),
    ).toBe(0);
    expect((await service.rotate(first.token)).status).toBe('reused');
  });

  it('AC-21: a token unused for more than an hour is refused', async () => {
    const { token, familyId } = await service.startSession('usr-002');
    at(61);
    expect(await service.rotate(token)).toEqual({ status: 'invalid' });
    // Expiry is not theft: the session is not revoked, it simply ended.
    expect(
      await db
        .getRepository(RefreshToken)
        .countBy({ familyId, revokedAt: IsNull() }),
    ).toBe(1);
  });

  it('AC-21: a token used within the hour rotates', async () => {
    const { token } = await service.startSession('usr-002');
    at(59);
    await rotated(token);
  });

  it('AC-22: a session ends 8 hours after login, however often it is refreshed', async () => {
    const session = await service.startSession('usr-002');
    const end = start + 8 * 60 * MINUTE;
    let token = session.token;
    for (let minutes = 50; minutes < 8 * 60; minutes += 50) {
      at(minutes);
      const next = await rotated(token);
      expect(next.expiresAt.getTime()).toBeLessThanOrEqual(end);
      token = next.token;
    }
    at(8 * 60);
    expect(await service.rotate(token)).toEqual({ status: 'invalid' });
    expect(await service.isSessionActive(session.familyId)).toBe(false);
  });

  it('AC-19: malformed and unknown tokens are invalid', async () => {
    for (const token of ['', 'abc', 'x'.repeat(43), 'é'.repeat(43)]) {
      expect(await service.rotate(token)).toEqual({ status: 'invalid' });
    }
  });

  it('AC-28: revoking a session ends it and keeps its rows', async () => {
    const { token, familyId } = await service.startSession('usr-002');
    expect(await service.findSession(token)).toEqual({
      userId: 'usr-002',
      familyId,
    });
    await service.revokeFamily(familyId);
    expect(await service.isSessionActive(familyId)).toBe(false);
    expect(await service.rotate(token)).toMatchObject({ status: 'reused' });
  });

  it('AC-12: cleanup deletes only sessions past their absolute end', async () => {
    const old = await service.startSession('usr-002');
    await rotated(old.token); // a revoked token in the old session
    at(7 * 60);
    const live = await service.startSession('usr-003');
    await rotated(live.token); // a revoked token in a live session
    at(8 * 60);
    await service.deleteExpiredSessions();
    const left = await rows();
    expect(left.every((r) => r.familyId === live.familyId)).toBe(true);
    expect(left).toHaveLength(2);
  });
});
