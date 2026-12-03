import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { Environment } from './config/environment.js';

/** Largest accepted JSON body (D-27). The biggest real request is under 1 kB. */
export const JSON_BODY_LIMIT = '10kb';

/**
 * Rejects a `__proto__` key anywhere in a JSON body. JSON.parse creates it as
 * an ordinary property, and later object copying could turn it into a
 * prototype change. The validation pipe cannot see it, because the DTO
 * transformation silently drops it, so it is rejected while parsing.
 */
function rejectPrototypeKeys(key: string, value: unknown): unknown {
  if (key === '__proto__') {
    throw new SyntaxError('Forbidden key in JSON body');
  }
  return value;
}

function noStore(
  _req: unknown,
  res: { setHeader(name: string, value: string): void },
  next: () => void,
): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

/**
 * Application-level settings shared by main.ts and the e2e tests, so the
 * tests exercise exactly the pipeline that runs in production.
 */
export function configureApp(app: NestExpressApplication): void {
  // Security headers (nosniff, CSP, frame protection, no X-Powered-By).
  app.use(helmet());
  // API responses hold sensitive data; browsers and proxies must not store them.
  app.use(noStore);
  // Rejects cross-site state-changing requests (Fetch Metadata, with an
  // Origin/Host fallback). The refresh cookie is already SameSite=Strict;
  // this is the second check OWASP and ASVS 3.5.1 ask for (D-67).
  app.enableCsrfProtection();
  // CORS stays disabled: the frontend reaches the API from the same origin (D-10).
  // After the header middleware, so parser errors carry the headers too.
  app.useBodyParser('json', {
    limit: JSON_BODY_LIMIT,
    reviver: rejectPrototypeKeys,
  });
  app.setGlobalPrefix('api');
  // Client IPs feed rate limits and security logs. Only a configured proxy
  // may supply them through X-Forwarded-For; never every proxy (D-69).
  const trustProxy = app
    .get<ConfigService<Environment, true>>(ConfigService)
    .get('TRUST_PROXY', { infer: true });
  if (trustProxy) {
    app.set(
      'trust proxy',
      trustProxy === 'loopback' ? 'loopback' : Number(trustProxy),
    );
  }
}
