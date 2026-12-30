import { Suspense } from "react";
import { AppShell, AppShellSkeleton } from "@/components/layout/app-shell";
import { adminNav } from "@/config/nav";
import { requireRole } from "@/lib/auth";
import { unreadCount } from "@/lib/marketplace/notifications";
import { PushToggle } from "@/components/push/push-toggle";

async function AdminShell({ children }: { children: React.ReactNode }) {
  const user = await requireRole("admin");
  const unread = await unreadCount(user.id);
  return (
    <AppShell nav={adminNav(unread)} areaLabel="Admin" homeHref="/admin" userLabel={user.fullName ?? "Administrator"} userSubLabel={user.email ?? undefined}>
      <PushToggle text="Get a phone notification every time a pro subscribes." />
      {children}
    </AppShell>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
