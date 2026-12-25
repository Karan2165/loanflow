import cron, { type ScheduledTask } from 'node-cron';
import { config } from '../config.js';
import { syncReminders } from '../services/reminderService.js';

let scheduledTask: ScheduledTask | null = null;

export function startReminderScheduler(): void {
  // Run immediately on boot
  try {
    const result = syncReminders();
    console.log(
      `[Scheduler] Initial reminder sync complete (${result.createdOrUpdated} active, ${result.resolved} resolved)`
    );
  } catch (err) {
    console.error('[Scheduler] Initial reminder sync failed:', err);
  }

  if (scheduledTask) {
    scheduledTask.stop();
  }

  if (!cron.validate(config.reminderCron)) {
    console.warn(`[Scheduler] Invalid cron expression "${config.reminderCron}", falling back to hourly.`);
  }
  const expression = cron.validate(config.reminderCron) ? config.reminderCron : '0 * * * *';

  scheduledTask = cron.schedule(expression, () => {
    try {
      const result = syncReminders();
      console.log(
        `[Scheduler] Periodic reminder sync (${result.createdOrUpdated} active, ${result.resolved} resolved)`
      );
    } catch (err) {
      console.error('[Scheduler] Periodic reminder sync error:', err);
    }
  });
}

export function stopReminderScheduler(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
