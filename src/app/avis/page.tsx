import { DashboardShell } from "@/components/dashboard-shell";
import { ReviewForm } from "@/components/v2-forms";
import { Avatar, Card, EmptyState, SectionHeading } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getMissionsToReview, getProjectsByIds, getReviewsForUser, getUsersByIds } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AvisPage() {
  const user = await requireUser();
  const [toReview, reviews] = await Promise.all([
    user.role === "client" ? getMissionsToReview(user.id) : Promise.resolve([]),
    getReviewsForUser(user.id, user.role),
  ]);
  const [projects, users] = await Promise.all([
    getProjectsByIds([...toReview.map((quote) => quote.projectId), ...reviews.map((review) => review.projectId)]),
    getUsersByIds([...toReview.map((quote) => quote.freelanceId), ...reviews.map((review) => review.clientId)]),
  ]);

  return (
    <DashboardShell
      user={{ name: user.name, role: user.role }}
      active="/avis"
      title="Avis et réputation"
      description="Vous pouvez noter un freelance une fois la mission terminée."
    >
      {toReview.length ? (
        <section>
          <SectionHeading title="Missions à évaluer" />
          <div className="mt-4 space-y-3">
            {toReview.map((quote) => {
              const project = projects.get(quote.projectId);
              const freelance = users.get(quote.freelanceId);
              return (
                <Card key={quote.id}>
                  <p className="font-medium text-ink">{project?.title ?? "Mission"}</p>
                  <p className="mt-1 text-sm text-muted">Freelance : {freelance?.name ?? "Membre"}</p>
                  <div className="mt-4 max-w-xl">
                    <ReviewForm quote={quote} />
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className={toReview.length ? "mt-10" : ""}>
        <SectionHeading title={user.role === "freelance" ? "Avis reçus" : "Avis donnés"} />
        {reviews.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="Aucun avis pour le moment"
              description="Les avis apparaissent ici une fois une mission terminée."
            />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {reviews.map((review) => {
              const project = projects.get(review.projectId);
              const client = users.get(review.clientId);
              return (
                <Card key={review.id}>
                  <div className="flex items-start gap-3">
                    <Avatar name={client?.name ?? "Client"} />
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{client?.name ?? "Client"} · {review.rating}/5</p>
                      <p className="mt-1 text-sm text-muted">{project?.title ?? "Mission"} · {formatDate(review.createdAt)}</p>
                      <p className="mt-3 text-sm leading-relaxed text-ink-soft">{review.comment}</p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
