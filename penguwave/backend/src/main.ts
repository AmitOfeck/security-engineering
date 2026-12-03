import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

// The port becomes configurable in T2 (validated configuration).
const PORT = 3001;

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  await app.listen(PORT);
}
await bootstrap();
