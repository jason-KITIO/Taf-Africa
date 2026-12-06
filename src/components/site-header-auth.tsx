import { getCurrentUser } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/lib/data";
import { SiteHeader } from "@/components/site-header";

export async function SiteHeaderAuth() {
  const user = await getCurrentUser();
  const unread = user ? await getUnreadNotificationCount(user.id) : 0;
  return <SiteHeader user={user ? { name: user.name, role: user.role } : null} unread={unread} />;
}
