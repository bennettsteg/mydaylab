import { SettingsView } from "@/components/settings/SettingsView";
import { requireUserId } from "@/lib/session";

export default async function HubSettingsPage() {
  const userId = await requireUserId();
  return <SettingsView userId={userId} />;
}
