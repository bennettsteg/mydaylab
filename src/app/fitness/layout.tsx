import { requireSignedIn } from "@/lib/session";
import { FitnessMobileNav } from "@/components/fitness/layout/FitnessMobileNav";
import { FitnessSidebar } from "@/components/fitness/layout/FitnessSidebar";

export default async function FitnessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireSignedIn();

  // A screen that contains `data-focus-screen` (the logging screen) owns the whole phone: the tab
  // bar and this padding step aside for it, and it draws its own header and bottom bar.
  return (
    <div className="group/shell fitness-theme flex min-w-0 flex-1 bg-background text-foreground">
      <FitnessSidebar />
      <main className="flex min-w-0 flex-1 flex-col px-4 pt-6 pb-above-tabbar group-has-[[data-focus-screen]]/shell:max-md:p-0 md:px-10 md:pt-9 md:pb-10">
        {children}
      </main>
      <div className="group-has-[[data-focus-screen]]/shell:hidden">
        <FitnessMobileNav />
      </div>
    </div>
  );
}
