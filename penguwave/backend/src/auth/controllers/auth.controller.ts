import {
  Body,
  Controller,
  Cookies,
  Get,
  HttpCode,
  Ip,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { REFRESH_COOKIE, REFRESH_COOKIE_PATH } from '../auth.constants.js';
import {
  AuthThrottlerGuard,
  LOGIN_ONLY,
} from '../guards/auth-throttler.guard.js';
import {
  type AuthenticatedUser,
  CurrentUser,
  Public,
} from '../decorators/auth.decorators.js';
import { Authenticated } from '../decorators/permissions.decorators.js';
import { AuthService, type SessionTokens } from '../services/auth.service.js';
import { LoginDto } from '../dto/login.dto.js';
import type { Permission } from '../../users/permissions.js';

/** The refresh cookie's attributes (D-3, D-66). `Secure` is never optional. */
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: REFRESH_COOKIE_PATH,
} as const;

interface SessionResponse {
  token: string;
  user: { id: string; email: string; role: string };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly adapterHost: HttpAdapterHost,
  ) {}

  @Public()
  @UseGuards(AuthThrottlerGuard)
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionResponse> {
    const session = await this.auth.login(body.email, body.password, ip);
    if (!session) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.respond(session, res);
  }

  @Public()
  @UseGuards(AuthThrottlerGuard)
  @SkipThrottle(LOGIN_ONLY)
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Cookies(REFRESH_COOKIE) token: string | undefined,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionResponse> {
    const session = token ? await this.auth.refresh(token, ip) : null;
    if (!session) {
      this.clearCookie(res);
      throw new UnauthorizedException('Authentication required');
    }
    return this.respond(session, res);
  }

  /**
   * Always succeeds, so logging out works even with a stale cookie (D-3).
   * Not rate limited (D-114): logout only removes access, and a refused
   * logout would leave the session alive while the user believes it ended.
   */
  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(
    @Cookies(REFRESH_COOKIE) token: string | undefined,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ message: string }> {
    await this.auth.logout(token, ip);
    this.clearCookie(res);
    return { message: 'Logged out' };
  }

  /**
   * The caller and their current permissions, so the frontend can decide what
   * to show without copying the role mapping (D-104). Display only: every
   * route still checks permissions itself.
   */
  @Authenticated()
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): {
    id: string;
    email: string;
    role: string;
    status: string;
    permissions: Permission[];
  } {
    // Mapped field by field, so a new column can never leak (backend.md).
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      permissions: [...user.permissions].sort(),
    };
  }

  private respond(session: SessionTokens, res: Response): SessionResponse {
    const { refreshToken, user } = session;
    const maxAge = Math.max(
      0,
      Math.round((refreshToken.expiresAt.getTime() - Date.now()) / 1000),
    );
    this.adapterHost.httpAdapter.setCookie(
      res,
      REFRESH_COOKIE,
      refreshToken.token,
      { ...COOKIE_OPTIONS, maxAge },
    );
    return {
      token: session.accessToken,
      user: { id: user.id, email: user.email, role: user.role },
    };
  }

  private clearCookie(res: Response): void {
    this.adapterHost.httpAdapter.clearCookie(
      res,
      REFRESH_COOKIE,
      COOKIE_OPTIONS,
    );
  }
}
