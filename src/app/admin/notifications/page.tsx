import type { Metadata } from "next";
import { NotificationList } from "@/components/marketplace/notification-list";
import { PageHeader } from "@/components/ui/page-header";
import { PushToggle } from "@/components/push/push-toggle";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Notifications" };

/** Admin alerts (owner request 2026-12-30): one for every pro who subscribes, also sent to the admin's phone. */
export default async function AdminNotificationsPage() {
  const user = await requireRole("admin");
  return (
    <>
      <PageHeader title="Notifications" description="A new one appears every time a pro subscribes." />
      <div className="mb-4"><PushToggle variant="setting" text="Phone notifications are off on this device." /></div>
      <NotificationList userId={user.id} timeZone="America/Chicago" />
    </>
  );
}
