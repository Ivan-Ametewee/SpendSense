import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { CommitmentsService } from './commitments.service.js';
import { CreateCommitmentDto } from './dto/create-commitment.dto.js';
import { ListCommitmentsQuery } from './dto/list-commitments.query.js';
import { UpdateCommitmentDto } from './dto/update-commitment.dto.js';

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

  @Patch(':commitmentId')
  async update(
    @CurrentUserId() userId: string,
    @Param('commitmentId', ParseIdPipe) commitmentId: string,
    @Body() body: UpdateCommitmentDto,
  ) {
    return ok(await this.commitments.update(userId, commitmentId, body));
  }
}
