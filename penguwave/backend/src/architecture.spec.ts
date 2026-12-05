import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * Module boundary rules checked on the source files (D-81). Text matching is
 * enough here: imports in this project are plain ES module statements.
 */
const SRC = import.meta.dirname;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

/** Paths of `src/`, relative and with forward slashes, e.g. `auth/auth.module.ts`. */
const files = sourceFiles(SRC).map((path) =>
  relative(SRC, path).split(sep).join('/'),
);

/** Module specifiers imported as values; `import type` statements are skipped. */
function valueImports(file: string): string[] {
  const text = readFileSync(join(SRC, file), 'utf8');
  return [
    ...text.matchAll(/^import\s+(?!type\s)[^;]*?from\s+'([^']+)'/gms),
  ].map((match) => match[1]);
}

const USER_ENTITIES = [
  'users/user.entity.js',
  'users/role-permission.entity.js',
];
/** The users module owns these tables; the seed and the database setup are the exceptions (D-72). */
const ALLOWED = ['users/', 'seed/', 'database/'];

const SESSION_ENTITY = 'sessions/refresh-token.entity.js';
/** The sessions module owns refresh_tokens; the database setup lists every entity (D-91). */
const SESSIONS_ALLOWED = ['sessions/', 'database/'];

describe('module boundaries', () => {
  it('AC-2: there is no barrel index.ts under src/ (D-74)', () => {
    expect(files.filter((file) => /(^|\/)index\.ts$/.test(file))).toEqual([]);
  });

  it('AC-1: only users/, seed/ and database/ import the users entities as values (D-72)', () => {
    const offenders = files
      .filter((file) => !ALLOWED.some((dir) => file.startsWith(dir)))
      .filter((file) =>
        valueImports(file).some((spec) =>
          USER_ENTITIES.some((entity) => spec.endsWith(entity)),
        ),
      );
    expect(offenders).toEqual([]);
  });

  it('AC-1 (spec 4): only sessions/ and database/ import the RefreshToken entity as a value (D-91)', () => {
    const offenders = files
      .filter((file) => !SESSIONS_ALLOWED.some((dir) => file.startsWith(dir)))
      .filter((file) =>
        valueImports(file).some((spec) => spec.endsWith(SESSION_ENTITY)),
      );
    expect(offenders).toEqual([]);
  });

  it('AC-5 (spec 6): emails are normalised only in common/email.ts (D-139)', () => {
    // Lowercasing an email anywhere else would skip NFKC and let a
    // look-alike through. No other source file needs toLowerCase().
    const offenders = files
      .filter((file) => !file.endsWith('.spec.ts') && file !== 'common/email.ts')
      .filter((file) => /\.toLowerCase\(/.test(readFileSync(join(SRC, file), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('finds the source files and their imports (guards the checks above)', () => {
    expect(files).toContain('auth/auth.module.ts');
    expect(files).toContain('common/email.ts');
    expect(valueImports('users/users.module.ts')).toContain('./user.entity.js');
    expect(valueImports('database/database.module.ts')).toContain(
      '../sessions/refresh-token.entity.js',
    );
  });
});
