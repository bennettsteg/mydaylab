// Runs in the browser.

/** The part of `navigator.serviceWorker` used here. */
export interface BrowserServiceWorkers {
  getRegistration(): Promise<
    { pushManager?: { getSubscription(): Promise<{ endpoint: string } | null> } } | undefined
  >;
}

/**
 * This browser's push endpoint, if it has one. Never throws: sign-out asks, and has to go ahead
 * whatever the browser says. Doesn't wait for a service worker that isn't registered.
 */
export async function currentEndpoint(
  serviceWorkers: BrowserServiceWorkers | undefined,
): Promise<string | undefined> {
  try {
    const registration = await serviceWorkers?.getRegistration();
    return (await registration?.pushManager?.getSubscription())?.endpoint;
  } catch {
    return undefined;
  }
}
