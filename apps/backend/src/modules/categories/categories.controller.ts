import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { ParseIdPipe } from '../../common/validation/parse-id.pipe.js';
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { ListCategoriesQuery } from './dto/list-categories.query.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  async list(
    @CurrentUserId() userId: string,
    @Query() query: ListCategoriesQuery,
  ) {
    return ok(await this.categories.list(userId, query));
  }

  @Post()
  async create(
    @CurrentUserId() userId: string,
    @Body() body: CreateCategoryDto,
  ) {
    return ok(await this.categories.create(userId, body));
  }

  @Patch(':categoryId')
  async update(
    @CurrentUserId() userId: string,
    @Param('categoryId', ParseIdPipe) categoryId: string,
    @Body() body: UpdateCategoryDto,
  ) {
    return ok(await this.categories.update(userId, categoryId, body));
  }

  /** Archives (or, if never used, deletes) a category. */
  @Delete(':categoryId')
  async archive(
    @CurrentUserId() userId: string,
    @Param('categoryId', ParseIdPipe) categoryId: string,
  ) {
    return ok(await this.categories.archive(userId, categoryId));
  }
}
