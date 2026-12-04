import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventTag } from './event-tag.entity.js';
import { SecurityEvent } from './event.entity.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([SecurityEvent, EventTag])],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
