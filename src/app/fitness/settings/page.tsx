import { SettingsView } from "@/components/settings/SettingsView";
import { requireUserId } from "@/lib/session";

/** Settings in Fitness's shell, so its navigation and theme stay while the Account changes them. */
export default async function FitnessSettingsPage() {
  const userId = await requireUserId();
  return <SettingsView userId={userId} />;
}
