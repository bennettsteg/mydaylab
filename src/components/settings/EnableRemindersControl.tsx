"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  describeDeviceSupport,
  describeSubscribeError,
  type DeviceFacts,
} from "@/lib/push/deviceSupport";
import { enableThisDevice } from "@/lib/push/enableThisDevice";
import { disableDevicePush, enableDevicePush, sendTestPush } from "@/server-actions/push-actions";

interface EnableRemindersControlProps {
  vapidPublicKey: string | null;
  registeredEndpoints: string[];
}

type Message = { text: string; isError: boolean };

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const SERVICE_WORKER_READY_TIMEOUT_MS = 5000;

async function activeRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const timeout = new Promise<null>((resolve) =>
    setTimeout(() => resolve(null), SERVICE_WORKER_READY_TIMEOUT_MS),
  );
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

async function readFacts(
  vapidPublicKey: string | null,
  registeredEndpoints: string[],
): Promise<DeviceFacts> {
  const hasServiceWorker = "serviceWorker" in navigator;
  const hasPushManager = "PushManager" in window;
  const hasNotification = "Notification" in window;

  let subscribed = false;
  if (hasServiceWorker && hasPushManager) {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    subscribed = !!subscription && registeredEndpoints.includes(subscription.endpoint);
  }

  const isIos =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  return {
    serverConfigured: vapidPublicKey !== null,
    isSecureContext: window.isSecureContext,
    hasServiceWorker,
    hasPushManager,
    hasNotification,
    isIos,
    isStandalone,
    permission: hasNotification ? Notification.permission : "default",
    subscribed,
  };
}

export function EnableRemindersControl({
  vapidPublicKey,
  registeredEndpoints,
}: EnableRemindersControlProps) {
  const [facts, setFacts] = useState<DeviceFacts | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  async function refresh() {
    setFacts(await readFacts(vapidPublicKey, registeredEndpoints));
  }

  useEffect(() => {
    let cancelled = false;
    readFacts(vapidPublicKey, registeredEndpoints).then((next) => {
      if (!cancelled) setFacts(next);
    });
    return () => {
      cancelled = true;
    };
  }, [vapidPublicKey, registeredEndpoints]);

  async function handleEnable() {
    if (!vapidPublicKey) return;
    setBusy(true);
    setMessage(null);
    try {
      // First, synchronously inside the click: iOS only shows the permission prompt for a gesture.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage({
          text:
            permission === "denied"
              ? describeSubscribeError(Object.assign(new Error(), { name: "NotAllowedError" }))
              : "Permission wasn't granted. Press the button again and choose Allow.",
          isError: true,
        });
        return;
      }

      const registration = await activeRegistration();
      if (!registration) {
        setMessage({
          text: "MyDayLab's background service isn't running, so reminders can't be set up. It only runs in the installed or production build. Reload and try again.",
          isError: true,
        });
        return;
      }

      const options = {
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      };
      const result = await enableThisDevice(registration.pushManager, options, enableDevicePush);
      setMessage(
        result.ok
          ? { text: "Reminders are on for this device.", isError: false }
          : { text: result.error, isError: true },
      );
    } catch (error) {
      setMessage({ text: describeSubscribeError(error), isError: true });
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function currentSubscription() {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.pushManager.getSubscription() ?? null;
  }

  async function handleDisable() {
    setBusy(true);
    setMessage(null);
    try {
      const subscription = await currentSubscription();
      if (subscription) {
        const endpoint = subscription.endpoint;
        await subscription.unsubscribe();
        await disableDevicePush(endpoint);
      }
      setMessage({ text: "Reminders are off for this device.", isError: false });
    } catch {
      setMessage({ text: "Couldn't turn off reminders on this device. Try again.", isError: true });
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function handleTest() {
    setBusy(true);
    setMessage(null);
    try {
      const subscription = await currentSubscription();
      if (!subscription) {
        setMessage({ text: "Enable reminders on this device first.", isError: true });
        return;
      }
      const result = await sendTestPush(subscription.endpoint);
      setMessage({ text: result.text, isError: !result.ok });
    } catch {
      setMessage({ text: "Couldn't send the test push. Try again.", isError: true });
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  if (!facts) {
    return <p className="text-sm text-muted-foreground">Checking this device…</p>;
  }

  const support = describeDeviceSupport(facts);

  return (
    <div className="space-y-3">
      {support.status === "can-enable" && (
        <Button type="button" onClick={handleEnable} disabled={busy}>
          {busy ? "Enabling…" : "Enable reminders on this device"}
        </Button>
      )}
      {support.status === "enabled" && (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 rounded-full bg-success" />
            Reminders are enabled on this device.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={handleTest} disabled={busy}>
              Send test push
            </Button>
            <Button type="button" variant="outline" onClick={handleDisable} disabled={busy}>
              Turn off on this device
            </Button>
          </div>
        </div>
      )}
      {"message" in support && (
        <p className="rounded-lg border border-border bg-surface-sunken px-4 py-3 text-sm">
          {support.message}
        </p>
      )}
      {message && (
        <p className={`text-sm ${message.isError ? "text-destructive" : "text-muted-foreground"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
