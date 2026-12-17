/** Push notification lewat Expo Push API. */
export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface Notifier {
  send(msg: PushMessage): Promise<void>;
}

export class ExpoNotifier implements Notifier {
  constructor(
    private readonly accessToken: string | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}
  async send(msg: PushMessage) {
    if (!msg.to.startsWith("ExponentPushToken[") && !msg.to.startsWith("ExpoPushToken[")) return;
    try {
      await this.fetchImpl("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
        },
        body: JSON.stringify({ ...msg, sound: "default" }),
      });
    } catch (e) {
      console.warn("[push] gagal", e);
    }
  }
}

export class MemoryNotifier implements Notifier {
  readonly sent: PushMessage[] = [];
  async send(msg: PushMessage) {
    this.sent.push(msg);
  }
}
