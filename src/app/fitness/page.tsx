import { DashboardView } from "@/components/fitness/dashboard/DashboardView";
import { getFitnessDashboard } from "@/lib/fitness/dashboard/store";
import { requireUserId } from "@/lib/session";

export default async function FitnessDashboardPage() {
  const userId = await requireUserId();
  return <DashboardView dashboard={await getFitnessDashboard(userId)} />;
}
