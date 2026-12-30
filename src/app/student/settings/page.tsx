import { SettingsView } from "@/components/settings/SettingsView";
import { requireUserId } from "@/lib/session";

export default async function StudentSettingsPage() {
  const userId = await requireUserId();
  return <SettingsView userId={userId} />;
}
