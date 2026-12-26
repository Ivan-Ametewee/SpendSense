import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Length } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Fields a user may set on their profile. Email comes from the token. */
export class CreateProfileDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  fullName?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  avatarUrl?: string | null;
}
