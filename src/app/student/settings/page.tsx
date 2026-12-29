import { SettingsView } from "@/components/settings/SettingsView";
import { requireUserId } from "@/lib/session";

/** Settings in Student's shell, so its navigation and theme stay while the Account changes them. */
export default async function StudentSettingsPage() {
  const userId = await requireUserId();
  return <SettingsView userId={userId} />;
}
