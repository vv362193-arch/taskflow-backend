import Pusher from "pusher";
import { env, isPusherConfigured } from "../config/env";

export let pusher: Pusher | null = null;

if (isPusherConfigured()) {
  pusher = new Pusher({
    appId: env.PUSHER_APP_ID,
    key: env.PUSHER_KEY,
    secret: env.PUSHER_SECRET,
    cluster: env.PUSHER_CLUSTER,
    useTLS: true,
  });
}

export function triggerPusher(channel: string, event: string, data: unknown): void {
  if (!pusher) return;
  pusher.trigger(channel, event, data).catch((err: unknown) => {
    console.error("Pusher trigger failed:", err);
  });
}
