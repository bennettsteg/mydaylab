export interface BrowserServiceWorkers {
  getRegistration(): Promise<
    { pushManager?: { getSubscription(): Promise<{ endpoint: string } | null> } } | undefined
  >;
}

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
