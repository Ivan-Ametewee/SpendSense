-- AlterTable
ALTER TABLE "notification_preferences" ADD COLUMN     "alert_frequency" VARCHAR(10) NOT NULL DEFAULT 'WEEKLY',
ADD COLUMN     "bill_reminder_days" INTEGER NOT NULL DEFAULT 3;


ALTER TABLE "notification_preferences"
  ADD CONSTRAINT "notification_preferences_bill_reminder_days_check" CHECK ("bill_reminder_days" BETWEEN 0 AND 14),
  ADD CONSTRAINT "notification_preferences_alert_frequency_check" CHECK ("alert_frequency" IN ('DAILY', 'WEEKLY'));
