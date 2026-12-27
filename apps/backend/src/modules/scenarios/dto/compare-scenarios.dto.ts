import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsUUID,
} from 'class-validator';

/** POST /scenarios/compare (spec §17.7). */
export class CompareScenariosDto {
  @ArrayMinSize(2, { message: 'Choose at least two scenarios to compare.' })
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('all', { each: true, message: 'scenarioIds must be ids.' })
  scenarioIds!: string[];
}
