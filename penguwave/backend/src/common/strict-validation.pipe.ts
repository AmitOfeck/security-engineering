import {
  type ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';

/**
 * The global validation pipe, plus a check it cannot do itself: names that
 * exist on `Object.prototype` (`__proto__`, `constructor`, `toString`, ...).
 * The validation library looks each name up in a plain object, so such a
 * name counts as known and is dropped silently instead of being refused, and
 * Express parses `?__proto__=x` into an ordinary own key. Unknown names must
 * be refused, not ignored (D-1, D-86). JSON bodies are also checked for
 * `__proto__` while parsing (see app.setup.ts).
 */
export class StrictValidationPipe extends ValidationPipe {
  override transform(value: unknown, metadata: ArgumentMetadata) {
    if (
      ['body', 'query', 'param'].includes(metadata.type) &&
      typeof value === 'object' &&
      value !== null
    ) {
      for (const key of Object.keys(value)) {
        if (key in Object.prototype) {
          throw new BadRequestException(`property ${key} should not exist`);
        }
      }
    }
    return super.transform(value, metadata);
  }
}
