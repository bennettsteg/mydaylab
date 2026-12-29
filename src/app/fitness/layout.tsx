import { requireUserId } from "@/lib/session";
import { FitnessMobileNav } from "@/components/fitness/layout/FitnessMobileNav";
import { FitnessSidebar } from "@/components/fitness/layout/FitnessSidebar";

export default async function FitnessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The shell itself shows no data; this keeps it from rendering without a session.
  await requireUserId();

  // `fitness-theme` overrides the colour tokens (globals.css) for everything inside, so the shared
  // UI primitives pick up the slate-and-teal palette without any change of their own.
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
