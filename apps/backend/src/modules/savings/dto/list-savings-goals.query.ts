import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

/** Query for GET /savings-goals (api-specification.md §13.2). */
export class ListSavingsGoalsQuery {
  /** Archived goals are hidden unless asked for. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'includeArchived must be true or false.' })
  includeArchived?: boolean;
}
