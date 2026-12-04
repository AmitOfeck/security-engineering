import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { User } from './user.entity.js';

/**
 * The one owner of user data (D-72). Other modules read and, from spec 4,
 * change users only through this service; none of them registers the
 * `User` entity or reads the `users` table itself (D-76).
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  /** Emails are stored lowercased (D-4). The result carries the hash: only login uses it. */
  findByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({ email: email.toLowerCase() });
  }
}
