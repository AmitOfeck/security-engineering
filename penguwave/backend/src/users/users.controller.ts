import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/auth.decorators.js';
import { RequirePermissions } from '../auth/decorators/permissions.decorators.js';
import { UserThrottlerGuard } from '../common/user-throttler.guard.js';
import { CreateUserDto } from './create-user.dto.js';
import { UpdateUserDto } from './update-user.dto.js';
import { UserIdParam } from './user-id.param.js';
import type { MessageResponse, User as UserResponse } from '../../../shared/types/index.js';
import { toUserResponse } from './user.response.js';
import { UsersService } from './users.service.js';

/**
 * User management, for holders of `users:manage` only (C-5.4, D-77). The
 * permissions guard runs before validation, so anyone else gets 403 whatever
 * the body or id, and learns nothing about users. Requests count toward
 * the caller's per-user budget, shared with events (D-98).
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

  @Patch(':id')
  async update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param() params: UserIdParam,
    @Body() body: UpdateUserDto,
    @Ip() ip: string,
  ): Promise<UserResponse> {
    return toUserResponse(
      await this.users.update(actor.id, params.id, body, ip),
    );
  }

  @Delete(':id')
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param() params: UserIdParam,
    @Ip() ip: string,
  ): Promise<MessageResponse> {
    await this.users.remove(actor.id, params.id, ip);
    return { message: 'User deleted' };
  }
}
