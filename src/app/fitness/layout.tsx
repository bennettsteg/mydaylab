import { requireSignedIn } from "@/lib/session";
import { FitnessMobileNav } from "@/components/fitness/layout/FitnessMobileNav";
import { FitnessSidebar } from "@/components/fitness/layout/FitnessSidebar";

export default async function FitnessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireSignedIn();

  return (
    <div className="fitness-theme flex min-w-0 flex-1 bg-background text-foreground">
      <FitnessSidebar />
      <main className="flex min-w-0 flex-1 flex-col px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-10 md:pt-9 md:pb-10">
        {children}
      </main>
      <FitnessMobileNav />
    </div>
  );
}
