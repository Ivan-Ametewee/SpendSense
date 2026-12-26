import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { UpdatePreferencesDto } from './dto/update-preferences.dto.js';
import { PreferencesService } from './preferences.service.js';

@Controller('preferences')
export class PreferencesController {
  constructor(private readonly preferences: PreferencesService) {}

  @Get()
  async get(@CurrentUserId() userId: string) {
    return ok(await this.preferences.get(userId));
  }

  @Patch()
  async update(
    @CurrentUserId() userId: string,
    @Body() body: UpdatePreferencesDto,
  ) {
    return ok(await this.preferences.update(userId, body));
  }
}
