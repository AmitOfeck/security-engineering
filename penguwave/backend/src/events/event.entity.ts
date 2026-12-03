import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { EventTag } from './event-tag.entity.js';

export const SEVERITIES = ['HIGH', 'MEDIUM', 'LOW'] as const;
export type Severity = (typeof SEVERITIES)[number];

@Entity('events')
export class SecurityEvent {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id: string;

  /**
   * The analyst the event is assigned to (D-5). No foreign key: events stay
   * when their owner is deleted (D-20). Never returned by the API (D-13).
   */
  @Index()
  @Column({ type: 'varchar', length: 64 })
  userId: string;

  /** ISO-8601 UTC string; string order equals time order (D-28). */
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
