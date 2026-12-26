import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import {
  CurrentUser,
  CurrentUserId,
} from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import type { SupabaseIdentity } from '../auth/supabase-jwt.verifier.js';
import { CreateProfileDto } from './dto/create-profile.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** The caller's own profile. The id comes only from the verified token. */
  @Get('me')
  async me(@CurrentUserId() userId: string) {
    return ok(await this.users.getProfile(userId));
  }

  /** First-time profile setup for a newly authenticated user. */
  @Post('me')
  async create(
    @CurrentUser() identity: SupabaseIdentity,
    @Body() body: CreateProfileDto,
  ) {
    return ok(await this.users.createProfile(identity, body));
  }

  @Patch('me')
  async update(
    @CurrentUserId() userId: string,
    @Body() body: UpdateProfileDto,
  ) {
    return ok(await this.users.updateProfile(userId, body));
  }
}
