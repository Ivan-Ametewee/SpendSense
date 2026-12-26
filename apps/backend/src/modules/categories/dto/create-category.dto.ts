import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Editable category fields (type is fixed once created). */
export class CategoryFieldsDto {
  @IsOptional()
  @Matches(/^[a-z0-9_]{1,40}$/, {
    message: 'icon must be an icon name such as "restaurant".',
  })
  icon?: string;

  @IsOptional()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'color must be a hex colour such as #0F766E.',
  })
  color?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  description?: string;
}

export class CreateCategoryDto extends CategoryFieldsDto {
  @Transform(trim)
  @IsString()
  @Length(1, 50, { message: 'Enter a category name of up to 50 characters.' })
  name!: string;

  @IsIn(['INCOME', 'EXPENSE'], { message: 'type must be INCOME or EXPENSE.' })
  type!: 'INCOME' | 'EXPENSE';
}
