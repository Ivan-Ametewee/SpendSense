import { Controller, Get } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** The caller's own profile. The id comes only from the verified token. */
  @Get('me')
  async me(@CurrentUserId() userId: string) {
    return ok(await this.users.getProfile(userId));
  }
}
