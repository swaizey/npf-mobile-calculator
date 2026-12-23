const CACHE_NAME = "loan-calculator-pwa-v6";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.png",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith("loan-calculator-pwa-") && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }
  if (new URL(request.url).pathname.includes("/api/")) {
    event.respondWith(fetch(request));
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }

    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      if (request.mode === "navigate") {
        const offlinePage = await cache.match("./index.html");
        if (offlinePage) {
          return offlinePage;
        }
      }
      throw error;
    }
  })());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    console.error("Could not parse a push notification.", error);
  }

  const advance = payload.kind === "advance";
  const leadDays = [1, 3].includes(Number(payload.leadDays)) ? Number(payload.leadDays) : 1;
  const body = advance
    ? `A repayment is due in ${leadDays} day${leadDays === 1 ? "" : "s"}. Open the app to review the tracker.`
    : "A repayment is scheduled for today. Open the app to review the tracker.";
  const tag = typeof payload.tag === "string" ? payload.tag : `repayment-reminder-${Date.now()}`;

  event.waitUntil((async () => {
    await self.registration.showNotification("Loan repayment reminder", {
      body,
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      tag,
      renotify: false,
      vibrate: [350, 150, 350]
    });
    if (typeof self.navigator.setAppBadge === "function") {
      try {
        await self.navigator.setAppBadge(1);
      } catch (error) {
        console.error("Could not set the app badge.", error);
      }
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    if (typeof self.navigator.clearAppBadge === "function") {
      try {
        await self.navigator.clearAppBadge();
      } catch (error) {
        console.error("Could not clear the app badge.", error);
      }
    }
    const targetUrl = new URL("./", self.registration.scope);
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const appWindow = windows.find((client) => new URL(client.url).origin === targetUrl.origin);
    if (appWindow) {
      await appWindow.focus();
      return;
    }
    await self.clients.openWindow(targetUrl.href);
  })());
});
