import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';

/**
 * Editable account metadata. Type and currency are fixed after creation
 * (they would change the meaning of posted ledger activity).
 */
export class UpdateAccountDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 100, { message: 'Enter an account name of up to 100 characters.' })
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
