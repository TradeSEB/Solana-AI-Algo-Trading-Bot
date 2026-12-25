import type { RuntimeConfig } from "../config/index.js";
import type { Logger } from "../utils/logger.js";

export class AlertService {
  constructor(
    private readonly config: RuntimeConfig,
    private readonly logger: Logger,
  ) {}

  async send(message: string): Promise<void> {
    this.logger.info({ alert: message }, "alert");
    const token = this.config.env.TELEGRAM_BOT_TOKEN;
    const chatId = this.config.env.TELEGRAM_CHAT_ID;
    if (!token || !chatId) return;

    try {
      const url = `https://api.telegram.org/bot${token}/sendMessage`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: message }),
      });
      if (!response.ok) {
        this.logger.warn({ status: response.status }, "telegram alert failed");
      }
    } catch (error) {
      this.logger.warn({ err: error }, "telegram alert error");
    }
  }
}
