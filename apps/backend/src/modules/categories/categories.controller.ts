import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { ok } from '../../common/http/api-response.js';
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { ListCategoriesQuery } from './dto/list-categories.query.js';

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
}
