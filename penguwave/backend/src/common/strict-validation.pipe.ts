import {
  type ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';

/**
 * The global validation pipe, plus two checks it cannot do itself, on every
 * body, query and route parameter:
 *
 * - Names that exist on `Object.prototype` (`__proto__`, `constructor`,
 *   `toString`, ...). The validation library looks each name up in a plain
 *   object, so such a name counts as known and is dropped silently instead of
 *   being refused, and Express parses `?__proto__=x` into an ordinary own
 *   key. Unknown names must be refused, not ignored (D-1, D-86). JSON bodies
 *   are also checked for `__proto__` while parsing (see app.setup.ts).
 * - A NUL character in any string. Postgres cannot store or compare one in
 *   text (the query fails with a 500), and SQLite stops reading a `LIKE`
 *   pattern at it, so the two databases would answer differently (D-1, D-90).
 */
export class StrictValidationPipe extends ValidationPipe {
  override transform(value: unknown, metadata: ArgumentMetadata) {
    if (['body', 'query', 'param'].includes(metadata.type)) {
      checkInput(value);
    }
    return super.transform(value, metadata);
  }
}

function checkInput(value: unknown, name = 'value'): void {
  if (typeof value === 'string') {
    if (value.includes('\0')) {
      throw new BadRequestException(`${name} must not contain a NUL character`);
    }
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      if (key in Object.prototype) {
        throw new BadRequestException(`property ${key} should not exist`);
      }
      checkInput(item, key);
    }
  }
}
