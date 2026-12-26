import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { CommitmentsService } from './commitments.service.js';
import { CreateCommitmentDto } from './dto/create-commitment.dto.js';
import { ListCommitmentsQuery } from './dto/list-commitments.query.js';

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

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: ListCommitmentsQuery,
  ) {
    return paginated(await this.commitments.list(userId, query));
  }

  @Get(':commitmentId')
  async get(
    @CurrentUserId() userId: string,
    @Param('commitmentId', ParseIdPipe) commitmentId: string,
  ) {
    return ok(await this.commitments.get(userId, commitmentId));
  }
}
