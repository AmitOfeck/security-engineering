import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SessionsModule } from '../sessions/sessions.module.js';
import { RolePermission } from './role-permission.entity.js';
import { User } from './user.entity.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

/**
 * Owns the users and role_permissions tables and serves the user management
 * API; shares only UsersService (D-72). Ends a disabled user's sessions
 * through SessionsModule, which depends on nothing, so no cycle (D-90).
 */
@Module({
  imports: [TypeOrmModule.forFeature([User, RolePermission]), SessionsModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
