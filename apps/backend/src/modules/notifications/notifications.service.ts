import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.js';
import {
  DEFAULT_PAGE_SIZE,
  decodeCursor,
  toPage,
} from '../../common/http/pagination.js';
import { Prisma } from '../../generated/prisma/client.js';
import type {
  NotificationStatus,
  NotificationType,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  deliverAt,
  isEnabled,
  type NotificationSettings,
} from './domain/notification-rules.js';
import type { UpdateNotificationPreferencesDto } from './dto/notification-preferences.dto.js';

export interface NewNotification {
  type: NotificationType;
  title: string;
  message: string;
  /** The records and figures behind the notification. */
  data?: Prisma.InputJsonObject;
  /**
   * What the alert is about (Task 9.2.5). A second notification with the
   * same key for the user is not created.
   */
  dedupeKey?: string;
}

const notFound = () =>
  new AppException(
    ErrorCode.RESOURCE_NOT_FOUND,
    'We could not find that notification.',
    HttpStatus.NOT_FOUND,
  );

/** In-app notifications and their preferences (Phase 9.1). */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Task 9.1.2: creates a notification unless the user turned that kind
   * off, or it duplicates an earlier one (both return null). Inside quiet hours it is scheduled for when they
   * end, in the user's timezone.
   */
  async create(userId: string, input: NewNotification, now = new Date()) {
    const [settings, prefs] = await Promise.all([
      this.settings(userId),
      this.prisma.userPreference.findUnique({ where: { userId } }),
    ]);
    if (!isEnabled(input.type, settings)) return null;
    const at = deliverAt(now, settings, prefs?.timezone ?? 'Africa/Accra');
    try {
      return await this.prisma.notification.create({
        data: {
          userId,
          type: input.type,
          title: input.title,
          message: input.message,
          data: input.data,
          dedupeKey: input.dedupeKey ?? null,
          scheduledAt: at,
          createdAt: now,
        },
      });
    } catch (error) {
      // Already notified about this (also under concurrent runs).
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Task 9.1.3: newest first, cursor-paged. Notifications held for quiet
   * hours appear once their time comes.
   */
  async list(
    userId: string,
    query: { status?: NotificationStatus; limit?: number; cursor?: string },
    now = new Date(),
  ) {
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...(query.status ? { status: query.status } : {}),
        OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
        ...(after
          ? {
              AND: [
                {
                  OR: [
                    { createdAt: { lt: after.at } },
                    { createdAt: after.at, id: { lt: after.id } },
                  ],
                },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    return toPage(rows, limit, (n) => ({ at: n.createdAt, id: n.id }));
  }

  async get(userId: string, notificationId: string) {
    const found = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!found) throw notFound();
    return found;
  }

  /** Task 9.1.4: idempotent; a dismissed notification stays dismissed. */
  async markRead(userId: string, notificationId: string, now = new Date()) {
    const n = await this.get(userId, notificationId);
    if (n.status === 'READ' || n.status === 'DISMISSED') return n;
    return this.prisma.notification.update({
      where: { id: n.id },
      data: { status: 'READ', readAt: n.readAt ?? now },
    });
  }

  async dismiss(userId: string, notificationId: string, now = new Date()) {
    const n = await this.get(userId, notificationId);
    if (n.status === 'DISMISSED') return n;
    return this.prisma.notification.update({
      where: { id: n.id },
      data: { status: 'DISMISSED', readAt: n.readAt ?? now },
    });
  }

  /** Task 9.1.5: the user's settings, or the defaults. */
  async settings(userId: string): Promise<NotificationSettings> {
    const stored = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });
    if (!stored) return { ...DEFAULT_NOTIFICATION_SETTINGS };
    return {
      billsEnabled: stored.billsEnabled,
      shortfallEnabled: stored.shortfallEnabled,
      incomeEnabled: stored.incomeEnabled,
      savingsEnabled: stored.savingsEnabled,
      quietHoursEnabled: stored.quietHoursEnabled,
      quietHoursStart: stored.quietHoursStart,
      quietHoursEnd: stored.quietHoursEnd,
      billReminderDays: stored.billReminderDays,
      alertFrequency:
        stored.alertFrequency as NotificationSettings['alertFrequency'],
    };
  }

  async updateSettings(
    userId: string,
    input: UpdateNotificationPreferencesDto,
  ) {
    const data = {
      billsEnabled: input.billsEnabled,
      shortfallEnabled: input.shortfallEnabled,
      incomeEnabled: input.incomeEnabled,
      savingsEnabled: input.savingsEnabled,
      quietHoursEnabled: input.quietHoursEnabled,
      quietHoursStart: input.quietHoursStart,
      quietHoursEnd: input.quietHoursEnd,
      billReminderDays: input.billReminderDays,
      alertFrequency: input.alertFrequency,
    };
    await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return this.settings(userId);
  }
}
