import {
  type ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';

/**
 * The global validation pipe, plus one check it cannot do itself: a
 * `__proto__` key. Express parses `?__proto__=x` into an ordinary own key,
 * and the DTO transformation drops it silently, so `forbidNonWhitelisted`
 * never sees it. Unknown names must be refused, not ignored (D-86); JSON
 * bodies get the same check while parsing (see app.setup.ts).
 */
export class StrictValidationPipe extends ValidationPipe {
  override transform(value: unknown, metadata: ArgumentMetadata) {
    if (
      typeof value === 'object' &&
      value !== null &&
      Object.hasOwn(value, '__proto__')
    ) {
      throw new BadRequestException('property __proto__ should not exist');
    }
    return super.transform(value, metadata);
  }
}
