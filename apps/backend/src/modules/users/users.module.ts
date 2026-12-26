import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [AccountingModule, CategoriesModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
