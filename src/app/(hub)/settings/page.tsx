import { SettingsView } from "@/components/settings/SettingsView";
import { requireUserId } from "@/lib/session";

/** Settings in the Hub's shell. The same page is mounted under each Sub-app. */
export default async function HubSettingsPage() {
  const userId = await requireUserId();
  return <SettingsView userId={userId} />;
}
