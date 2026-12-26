import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { isSupportedCurrency } from '../../common/money/currencies.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { UpdatePreferencesDto } from './dto/update-preferences.dto.js';

export interface PreferencesView {
  defaultCurrency: string;
  timezone: string;
  /** Minor units, serialized as a string. */
  safetyBuffer: string;
  weekStartsOn: number;
}

@Injectable()
export class PreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<PreferencesView> {
    const pref = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    if (!pref) throw notSetUp();
    return toView(pref);
  }

  async update(
    userId: string,
    input: UpdatePreferencesDto,
  ): Promise<PreferencesView> {
    if (
      input.defaultCurrency !== undefined &&
      !isSupportedCurrency(input.defaultCurrency)
    ) {
      throw new AppException(
        ErrorCode.INVALID_CURRENCY,
        'That currency is not supported yet.',
        HttpStatus.BAD_REQUEST,
        [{ field: 'defaultCurrency', message: 'Supported currencies: GHS.' }],
      );
    }
    const data: Prisma.UserPreferenceUpdateInput = {};
    if (input.defaultCurrency !== undefined) {
      data.defaultCurrency = input.defaultCurrency;
    }
    if (input.timezone !== undefined) data.timezone = input.timezone;
    if (input.safetyBuffer !== undefined) {
      data.safetyBuffer = BigInt(input.safetyBuffer);
    }
    if (input.weekStartsOn !== undefined) {
      data.weekStartsOn = input.weekStartsOn;
    }
    try {
      return toView(
        await this.prisma.userPreference.update({ where: { userId }, data }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw notSetUp();
      }
      throw error;
    }
  }
}

function toView(pref: {
  defaultCurrency: string;
  timezone: string;
  safetyBuffer: bigint;
  weekStartsOn: number;
}): PreferencesView {
  return {
    defaultCurrency: pref.defaultCurrency,
    timezone: pref.timezone,
    safetyBuffer: pref.safetyBuffer.toString(),
    weekStartsOn: pref.weekStartsOn,
  };
}

function notSetUp() {
  return new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    'Your profile has not been set up yet.',
    HttpStatus.NOT_FOUND,
  );
}
