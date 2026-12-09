import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import type { Severity } from '../../../shared/types/index.js';
import { EventTag } from './event-tag.entity.js';

@Entity('events')
export class SecurityEvent {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id: string;

  /**
   * The analyst the event is assigned to. No foreign key: events stay
   * when their owner is deleted. Never returned by the API.
   */
  @Index()
  @Column({ type: 'varchar', length: 64 })
  userId: string;

  /** ISO-8601 UTC string; string order equals time order. */
  @Index()
  @Column({ type: 'varchar', length: 24 })
  timestamp: string;

  @Column({ type: 'varchar', length: 8 })
  severity: Severity;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 253 })
  assetHostname: string;

  @Column({ type: 'varchar', length: 45 })
  assetIp: string;

  @Column({ type: 'varchar', length: 45 })
  sourceIp: string;

  @OneToMany(() => EventTag, (tag) => tag.event)
  tags: Relation<EventTag[]>;
}
