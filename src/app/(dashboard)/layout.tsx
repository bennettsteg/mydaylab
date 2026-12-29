import { requireUserId } from "@/lib/session";
import { MobileNav } from "@/components/student/layout/MobileNav";
import { Sidebar } from "@/components/student/layout/Sidebar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The shell itself shows no data; this keeps it from rendering without a session.
  await requireUserId();

  return (
    <div className="flex flex-1 min-w-0">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-10 md:pt-9 md:pb-10">
        {children}
      </main>
      <MobileNav />
    </div>
  );
}
