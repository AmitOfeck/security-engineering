import { Body, Controller, Get, Ip, Post, UseGuards } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/auth.decorators.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorators.js';
import { UserThrottlerGuard } from '../common/user-throttler.guard.js';
import { CreateUserDto } from './create-user.dto.js';
import { toUserResponse, type UserResponse } from './user.response.js';
import { UsersService } from './users.service.js';

/**
 * User management, for holders of `users:manage` only (C-5.4, D-77). The
 * permissions guard runs before validation, so anyone else gets 403 whatever
 * the body or id, and learns nothing about users. Requests count toward
 * the caller's per-user budget, shared with events (D-97).
 */
@RequirePermissions('users:manage')
@UseGuards(UserThrottlerGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async list(): Promise<UserResponse[]> {
    return (await this.users.list()).map(toUserResponse);
  }

  @Post()
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: CreateUserDto,
    @Ip() ip: string,
  ): Promise<UserResponse> {
    return toUserResponse(await this.users.create(actor.id, body, ip));
  }
}
