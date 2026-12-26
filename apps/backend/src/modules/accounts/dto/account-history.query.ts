import { IsIn, IsOptional } from 'class-validator';
import { PaginationQuery } from '../../../common/http/pagination.js';

export class AccountHistoryQuery extends PaginationQuery {
  /** Newest first (default) or oldest first. */
  @IsOptional()
  @IsIn(['desc', 'asc'], { message: 'order must be asc or desc.' })
  order?: 'desc' | 'asc';
}
