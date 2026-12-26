import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CreateTransactionDto } from './create-transaction.dto.js';

export class ReverseTransactionDto {
  /** Why the transaction is being undone; kept on the reversal. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/** Reverse a posted income/expense and record what should have happened. */
export class CorrectTransactionDto extends ReverseTransactionDto {
  @ValidateNested()
  @Type(() => CreateTransactionDto)
  replacement!: CreateTransactionDto;
}
