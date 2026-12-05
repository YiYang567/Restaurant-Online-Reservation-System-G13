import type { NotificationPort } from "../application/notification-port.js";

export class ConsoleNotificationService
  implements NotificationPort
{
  async send(message: string): Promise<void> {
    console.log(message);
  }
}
