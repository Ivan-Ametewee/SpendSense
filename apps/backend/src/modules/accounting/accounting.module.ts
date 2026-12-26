import { Module } from '@nestjs/common';

/**
 * Double-entry accounting engine (architecture.md §8). Other modules use
 * its exported application services; they never write journal tables
 * directly.
 */
@Module({
  providers: [],
  exports: [],
})
export class AccountingModule {}
