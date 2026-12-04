import { getCurrentUser } from "@/lib/auth";
import { getNotificationsForUser } from "@/lib/demo-store";
import { SiteHeader } from "@/components/site-header";

export async function SiteHeaderAuth() {
  const user = await getCurrentUser();
  const unread = user ? getNotificationsForUser(user.id).filter((item) => !item.readAt).length : 0;
  return <SiteHeader user={user ? { name: user.name, role: user.role } : null} unread={unread} />;
}
