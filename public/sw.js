const OFFLINE_CACHE = "mydaylab-offline-v3";
const PRE_RENAME_OFFLINE_CACHE_PREFIX = "studydesk-offline-";
const OFFLINE_CACHE_PREFIXES = ["mydaylab-offline-", PRE_RENAME_OFFLINE_CACHE_PREFIX];
const OFFLINE_URL = "/offline.html";
const TUNNEL_UNREACHABLE_STATUSES = [502, 503, 504];

function shouldHandleFetch(request) {
  return request.method === "GET" && request.mode === "navigate";
}

function shouldServeOfflineFallback(outcome) {
  if (outcome.networkError) return true;
  return TUNNEL_UNREACHABLE_STATUSES.includes(outcome.status);
}

function staleCacheNames(keys, current) {
  return keys.filter(
    (key) => OFFLINE_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix)) && key !== current,
  );
}

const DEFAULT_URL = "/student/assignments";
const NOTIFICATION_ICON = "/icons/icon-192.png";
const NOTIFICATION_TAG = "mydaylab-reminder";

function sameOriginPathOrDefault(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : DEFAULT_URL;
}

/**
 * A push with no or unreadable data still yields a notification: iOS revokes push permission
 * for a worker that receives a push and shows nothing.
 */
function parsePushPayload(text) {
  const fallback = {
    title: "MyDayLab",
    body: "You have assignments due today.",
    url: DEFAULT_URL,
  };
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    return fallback;
  }
  if (!data || typeof data !== "object") return fallback;
  return {
    title: typeof data.title === "string" && data.title ? data.title : fallback.title,
    body: typeof data.body === "string" && data.body ? data.body : fallback.body,
    url: sameOriginPathOrDefault(data.url),
  };
}

function buildNotification(payload) {
  return {
    title: payload.title,
    options: {
      body: payload.body,
      icon: NOTIFICATION_ICON,
      badge: NOTIFICATION_ICON,
      tag: NOTIFICATION_TAG,
      data: { url: payload.url },
    },
  };
}

function planNotificationClick(clientUrls, targetPath, origin) {
  const sameOrigin = [];
  clientUrls.forEach((href, index) => {
    try {
      const url = new URL(href);
      if (url.origin === origin) sameOrigin.push({ index, pathname: url.pathname });
    } catch {}
  });
  const targetPathname = new URL(targetPath, origin).pathname;
  const onTarget = sameOrigin.find((c) => c.pathname === targetPathname);
  if (onTarget) return { action: "focus", index: onTarget.index, navigate: false };
  if (sameOrigin.length > 0) return { action: "focus", index: sameOrigin[0].index, navigate: true };
  return { action: "open", url: origin + targetPath };
}

if (typeof ServiceWorkerGlobalScope !== "undefined" && self instanceof ServiceWorkerGlobalScope) {
  self.addEventListener("install", (event) => {
    event.waitUntil(
      caches
        .open(OFFLINE_CACHE)
        .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
        .then(() => self.skipWaiting()),
    );
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) =>
          Promise.all(staleCacheNames(keys, OFFLINE_CACHE).map((key) => caches.delete(key))),
        )
        .then(() => self.clients.claim()),
    );
  });

  const offlineResponse = async () => {
    const cached = await caches.match(OFFLINE_URL, { cacheName: OFFLINE_CACHE });
    return (
      cached ||
      new Response("Can't reach MyDayLab. Check your connection.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    );
  };

  self.addEventListener("fetch", (event) => {
    if (!shouldHandleFetch(event.request)) return;

    event.respondWith(
      (async () => {
        try {
          const response = await fetch(event.request);
          if (shouldServeOfflineFallback({ networkError: false, status: response.status })) {
            return offlineResponse();
          }
          return response;
        } catch {
          return offlineResponse();
        }
      })(),
    );
  });

  self.addEventListener("push", (event) => {
    let text = null;
    try {
      text = event.data ? event.data.text() : null;
    } catch {
      text = null;
    }
    const { title, options } = buildNotification(parsePushPayload(text));
    event.waitUntil(self.registration.showNotification(title, options));
  });

  self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const targetPath = sameOriginPathOrDefault(
      event.notification.data && event.notification.data.url,
    );

    event.waitUntil(
      (async () => {
        const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        const plan = planNotificationClick(
          windows.map((w) => w.url),
          targetPath,
          self.location.origin,
        );
        if (plan.action === "open") {
          await self.clients.openWindow(plan.url);
          return;
        }
        const client = windows[plan.index];
        if (plan.navigate && "navigate" in client) {
          // navigate() resolves to the (possibly new) client; focus after it lands.
          const navigated = await client.navigate(targetPath);
          await (navigated || client).focus();
        } else {
          await client.focus();
        }
      })(),
    );
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    OFFLINE_CACHE,
    OFFLINE_URL,
    shouldHandleFetch,
    shouldServeOfflineFallback,
    staleCacheNames,
    parsePushPayload,
    buildNotification,
    planNotificationClick,
  };
}
