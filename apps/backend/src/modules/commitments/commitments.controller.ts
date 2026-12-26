import { Body, Controller, Post } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { CommitmentsService } from './commitments.service.js';
import { CreateCommitmentDto } from './dto/create-commitment.dto.js';

@Controller('commitments')
export class CommitmentsController {
  constructor(private readonly commitments: CommitmentsService) {}

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateCommitmentDto,
  ) {
    return ok(await this.commitments.create(userId, body));
  }
}
