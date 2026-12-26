import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { CategoryFieldsDto } from './create-category.dto.js';

/** Type is fixed after creation; isActive=true restores an archived category. */
export class UpdateCategoryDto extends CategoryFieldsDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 50, { message: 'Enter a category name of up to 50 characters.' })
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
