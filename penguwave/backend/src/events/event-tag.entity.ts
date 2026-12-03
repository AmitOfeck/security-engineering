import {
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { SecurityEvent } from './event.entity.js';

/** One row per tag of an event, so events can be filtered by tag in SQL (D-29). */
@Entity('event_tags')
export class EventTag {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  eventId: string;

  @Index()
  @PrimaryColumn({ type: 'varchar', length: 50 })
  tag: string;

  @ManyToOne(() => SecurityEvent, (event) => event.tags, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'eventId' })
  event: Relation<SecurityEvent>;
}
