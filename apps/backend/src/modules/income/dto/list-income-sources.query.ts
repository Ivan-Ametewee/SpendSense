import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class ListIncomeSourcesQuery {
  /** Archived sources are hidden unless asked for. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'includeArchived must be true or false.' })
  includeArchived?: boolean;
}
