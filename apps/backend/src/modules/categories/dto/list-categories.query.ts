import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class ListCategoriesQuery {
  @IsOptional()
  @IsIn(['INCOME', 'EXPENSE'], { message: 'type must be INCOME or EXPENSE.' })
  type?: 'INCOME' | 'EXPENSE';

  /** Archived categories are hidden unless asked for. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'includeArchived must be true or false.' })
  includeArchived?: boolean;
}
