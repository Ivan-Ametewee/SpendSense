import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { SupabaseIdentity } from '../auth/supabase-jwt.verifier.js';
import type { CreateProfileDto } from './dto/create-profile.dto.js';
import type { UpdateProfileDto } from './dto/update-profile.dto.js';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  createdAt: Date;
}

const PROFILE_FIELDS = {
  id: true,
  email: true,
  fullName: true,
  avatarUrl: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** The profile of `userId` — always the authenticated user's own id. */
  async getProfile(userId: string): Promise<UserProfile> {
    const profile = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PROFILE_FIELDS,
    });
    if (!profile) throw profileNotFound();
    return profile;
  }

  /** Updates only the caller's own row, and only allowlisted fields. */
  async updateProfile(
    userId: string,
    input: UpdateProfileDto,
  ): Promise<UserProfile> {
    const data: Prisma.UserUpdateInput = {};
    if (input.fullName !== undefined) data.fullName = input.fullName;
    if (input.avatarUrl !== undefined) data.avatarUrl = input.avatarUrl;
    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data,
        select: PROFILE_FIELDS,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw profileNotFound();
      }
      throw error;
    }
  }

  /**
   * Creates the caller's profile (and default preferences) on first use.
   * The primary key makes this safe against concurrent duplicate requests.
   */
  async createProfile(
    identity: SupabaseIdentity,
    input: CreateProfileDto,
  ): Promise<UserProfile> {
    if (!identity.email) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Your account needs an email address to create a profile.',
        HttpStatus.BAD_REQUEST,
      );
    }
    try {
      return await this.prisma.user.create({
        data: {
          id: identity.id,
          email: identity.email,
          fullName: input.fullName ?? null,
          avatarUrl: input.avatarUrl ?? null,
          preference: { create: {} },
        },
        select: PROFILE_FIELDS,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new AppException(
          ErrorCode.DUPLICATE_OPERATION,
          'Your profile already exists.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }
}

function profileNotFound() {
  return new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    'Your profile has not been set up yet.',
    HttpStatus.NOT_FOUND,
  );
}
