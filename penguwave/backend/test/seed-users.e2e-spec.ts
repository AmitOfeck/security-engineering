import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import Database from 'better-sqlite3';
import { DataSource } from 'typeorm';
import { User } from '../src/users/user.entity.js';
import { runBuiltApp } from './built-app.js';
import { createTestApp } from './test-app.js';

const testPasswords = {
  SEED_ADMIN_PASSWORD: 'test-only-admin-pw',
  SEED_ANALYST_PASSWORD: 'test-only-analyst-pw',
  SEED_VIEWER_PASSWORD: 'test-only-viewer-pw',
  SEED_DISABLED_PASSWORD: 'test-only-disabled-pw',
};

const STARTED = 'Nest application successfully started';

async function tempDbEnv(): Promise<Record<string, string>> {
  const dir = await mkdtemp(join(tmpdir(), 'penguwave-db-'));
  return {
    DB_TYPE: 'sqlite',
    DB_PATH: join(dir, 'test.sqlite'),
    PORT: String(40000 + Math.floor(Math.random() * 20000)),
  };
}

describe('Seed: users (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  it('AC-4: creates the four users of D-19', async () => {
    const users = await db.getRepository(User).find({ order: { id: 'ASC' } });
    expect(
      users.map(({ id, email, role, status }) => ({ id, email, role, status })),
    ).toEqual([
      {
        id: 'usr-001',
        email: 'admin@penguwave.io',
        role: 'admin',
        status: 'active',
      },
      {
        id: 'usr-002',
        email: 'analyst@penguwave.io',
        role: 'analyst',
        status: 'active',
      },
      {
        id: 'usr-003',
        email: 'viewer@penguwave.io',
        role: 'viewer',
        status: 'active',
      },
      {
        id: 'usr-004',
        email: 'disabled@penguwave.io',
        role: 'analyst',
        status: 'disabled',
      },
    ]);
  });

  it('AC-6: stores only argon2id hashes, never a seed password', async () => {
    const users = await db.getRepository(User).find();
    const everything = JSON.stringify(users);
    for (const user of users) {
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    }
    for (const password of Object.values(testPasswords)) {
      expect(everything).not.toContain(password);
    }
  });
});

// Startup rules need real restarts: the built app runs as a separate
// process against a temporary database file.
describe('Seed: users across restarts (e2e)', { timeout: 30_000 }, () => {
  it('AC-7: the first start fails without a seed password, naming the variable', async () => {
    const env = await tempDbEnv();
    const { SEED_ADMIN_PASSWORD: _omitted, ...others } = testPasswords;
    const { exitCode, output } = await runBuiltApp(
      { ...env, ...others },
      15_000,
      STARTED,
    );
    expect(exitCode).not.toBe(0);
    expect(output).toContain('SEED_ADMIN_PASSWORD is required');
    expect(output).not.toContain(STARTED);
  });

  it('AC-7: a failed seed writes no user', async () => {
    const env = await tempDbEnv();
    const { SEED_DISABLED_PASSWORD: _omitted, ...others } = testPasswords;
    await runBuiltApp({ ...env, ...others }, 15_000, STARTED);
    const file = new Database(env.DB_PATH, { readonly: true });
    try {
      const row = file.prepare('SELECT COUNT(*) AS n FROM users').get() as {
        n: number;
      };
      expect(row.n).toBe(0);
    } finally {
      file.close();
    }
  });

  it('AC-5, AC-9: a restart needs no passwords, adds nothing and keeps changes', async () => {
    const env = await tempDbEnv();
    const first = await runBuiltApp(
      { ...env, ...testPasswords },
      15_000,
      STARTED,
    );
    expect(first.output).toContain(STARTED);

    const file = new Database(env.DB_PATH);
    file
      .prepare('UPDATE users SET role = ? WHERE id = ?')
      .run('viewer', 'usr-002');
    file.close();

    const second = await runBuiltApp(env, 15_000, STARTED); // no SEED_*_PASSWORD at all
    expect(second.output).toContain(STARTED);
    expect(second.output).toContain('"usersAdded":0');
    expect(second.output).toContain('"eventsAdded":0');

    const after = new Database(env.DB_PATH, { readonly: true });
    try {
      const role = after
        .prepare('SELECT role FROM users WHERE id = ?')
        .get('usr-002') as {
        role: string;
      };
      const count = after.prepare('SELECT COUNT(*) AS n FROM users').get() as {
        n: number;
      };
      expect(role.role).toBe('viewer');
      expect(count.n).toBe(4);
    } finally {
      after.close();
    }
  });

  /** First start with every seed password, then `change` on the file. */
  async function seededThen(change: (file: Database.Database) => void) {
    const env = await tempDbEnv();
    const first = await runBuiltApp(
      { ...env, ...testPasswords },
      15_000,
      STARTED,
    );
    expect(first.output).toContain(STARTED);
    const file = new Database(env.DB_PATH);
    try {
      change(file);
    } finally {
      file.close();
    }
    return env;
  }

  const deleteViewer = (file: Database.Database) =>
    file.prepare('DELETE FROM users WHERE id = ?').run('usr-003');

  it('QA F-1 (spec 4): a deleted seed user is not restored on the next start (D-102)', async () => {
    const env = await seededThen(deleteViewer);
    // The seed passwords are still configured, as in a normal redeploy.
    const second = await runBuiltApp(
      { ...env, ...testPasswords },
      15_000,
      STARTED,
    );
    expect(second.output).toContain(STARTED);
    expect(second.output).toContain('"usersAdded":0');
    const after = new Database(env.DB_PATH, { readonly: true });
    try {
      const ids = after.prepare('SELECT id FROM users ORDER BY id').all();
      expect(ids).toEqual([
        { id: 'usr-001' },
        { id: 'usr-002' },
        { id: 'usr-004' },
      ]);
    } finally {
      after.close();
    }
  });

  it("QA F-2 (spec 4): the app starts when a deleted seed user's email was reused (D-102)", async () => {
    const env = await seededThen((file) => {
      deleteViewer(file);
      const now = new Date().toISOString();
      file
        .prepare(
          'INSERT INTO users (id, email, passwordHash, role, status, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(
          'c0ffee00-0000-4000-8000-000000000001',
          'viewer@penguwave.io',
          '$argon2id$not-a-real-hash',
          'viewer',
          'active',
          now,
          now,
        );
    });
    const second = await runBuiltApp(
      { ...env, ...testPasswords },
      15_000,
      STARTED,
    );
    expect(second.output).toContain(STARTED);
    expect(second.output).not.toContain('UNIQUE');
    const after = new Database(env.DB_PATH, { readonly: true });
    try {
      const owner = after
        .prepare('SELECT id FROM users WHERE email = ?')
        .get('viewer@penguwave.io');
      expect(owner).toEqual({ id: 'c0ffee00-0000-4000-8000-000000000001' });
    } finally {
      after.close();
    }
  });

  it('AC-3 (spec 2): the built app refuses a 14-character seed password, naming the variable only', async () => {
    const env = await tempDbEnv();
    const { exitCode, output } = await runBuiltApp(
      { ...env, ...testPasswords, SEED_VIEWER_PASSWORD: 'fourteen-chars' },
      15_000,
      STARTED,
    );
    expect(exitCode).not.toBe(0);
    expect(output).toContain('SEED_VIEWER_PASSWORD');
    expect(output).not.toContain('fourteen-chars');
  });
});
