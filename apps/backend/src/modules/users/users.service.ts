import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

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
    if (!profile) {
      throw new AppException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'Your profile has not been set up yet.',
        HttpStatus.NOT_FOUND,
      );
    }
    return profile;
  }
}
