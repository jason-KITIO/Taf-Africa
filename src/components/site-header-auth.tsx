import { getCurrentUser } from "@/lib/auth";
import { getNotificationsForUser, getUnreadNotificationCount } from "@/lib/data";
import { formatRelative } from "@/lib/format";
import { SiteHeader, type NotificationPreview } from "@/components/site-header";

const PREVIEW_SIZE = 6;

export async function SiteHeaderAuth() {
  const user = await getCurrentUser();
  if (!user) return <SiteHeader />;
  const [unread, latest] = await Promise.all([
    getUnreadNotificationCount(user.id),
    getNotificationsForUser(user.id, PREVIEW_SIZE),
  ]);
  // L'heure relative est calculée ici, côté serveur, pour que le rendu client affiche le même texte.
  const notifications: NotificationPreview[] = latest.map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    url: item.url,
    unread: !item.readAt,
    when: formatRelative(item.createdAt),
  }));
  return <SiteHeader user={{ name: user.name, role: user.role }} unread={unread} notifications={notifications} />;
}
