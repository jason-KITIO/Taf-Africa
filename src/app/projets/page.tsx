import type { Metadata } from "next";
import { SHARE_IMAGE } from "@/lib/site";
import Link from "next/link";
import { SiteFrame } from "@/components/site-frame";
import { Search } from "@/components/icons";
import { SlotMeter, StatusPill, TextLink } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import { projectState } from "@/lib/project-status";
import { getCategories, getCountriesByUserIds, getPublicProjects } from "@/lib/data";
import { cn } from "@/lib/utils";

type Sort = "recent" | "budget" | "places";

const sorts: { value: Sort; label: string }[] = [
  { value: "recent", label: "Récents" },
  { value: "budget", label: "Budget" },
  { value: "places", label: "Places libres" },
];

function href(params: { category?: string; q?: string; sort?: Sort }) {
  const search = new URLSearchParams();
  if (params.category) search.set("category", params.category);
  if (params.q) search.set("q", params.q);
  if (params.sort && params.sort !== "recent") search.set("sort", params.sort);
  const query = search.toString();
  return query ? `/projets?${query}` : "/projets";
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}): Promise<Metadata> {
  const { category, q } = await searchParams;
  const [categories, projects] = await Promise.all([getCategories(), getPublicProjects()]);
  const name = categories.find((item) => item.slug === category)?.name;
  const count = projects.filter((project) => !name || project.categorySlug === category).length;
  const title = name ? `Projets freelance en ${name.toLowerCase()}` : "Projets freelance ouverts";
  const description = `${count} projet${count > 1 ? "s" : ""} publié${count > 1 ? "s" : ""} par des clients d'Afrique francophone${name ? ` en ${name.toLowerCase()}` : ""}. Budgets en euros, nombre d'offres limité par projet.`;
  return {
    title,
    description,
    // Une recherche libre ne s'indexe pas ; une catégorie, si.
    alternates: { canonical: name ? `/projets?category=${category}` : "/projets" },
    robots: q ? { index: false, follow: true } : undefined,
    openGraph: { images: [SHARE_IMAGE], title, description, url: name ? `/projets?category=${category}` : "/projets" },
    twitter: { card: "summary_large_image", title, description, images: [SHARE_IMAGE] },
  };
}

export default async function ProjetsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; sort?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const sort: Sort = params.sort === "budget" || params.sort === "places" ? params.sort : "recent";
  const [all, categories] = await Promise.all([getPublicProjects(), getCategories()]);
  const countries = await getCountriesByUserIds(all.map((project) => project.clientId));
  const category = categories.find((item) => item.slug === params.category);

  const needle = q.toLowerCase();
  const matching = needle
    ? all.filter((project) =>
        [project.title, project.description, ...project.skills].some((text) => text.toLowerCase().includes(needle)),
      )
    : all;
  const counts = new Map<string, number>();
  for (const project of matching) counts.set(project.categorySlug, (counts.get(project.categorySlug) ?? 0) + 1);

  const projects = (category ? matching.filter((project) => project.categorySlug === category.slug) : matching).slice();
  if (sort === "budget") projects.sort((a, b) => b.budgetMax - a.budgetMax);
  if (sort === "places") projects.sort((a, b) => b.maxQuotes - b.quotesCount - (a.maxQuotes - a.quotesCount));

  const filters = [{ slug: undefined as string | undefined, name: "Tous les projets", count: matching.length }].concat(
    categories
      .map((item) => ({ slug: item.slug, name: item.name, count: counts.get(item.slug) ?? 0 }))
      .filter((item) => item.count > 0 || item.slug === category?.slug),
  );

  return (
    <SiteFrame>
      <div className="bg-paper">
        <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
          {/* En-tête : le titre et la recherche, rien d'autre. Le bouton rempli reste celui de la barre du haut. */}
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <h1 className="text-[36px] leading-[1.05] text-ink sm:text-[52px]">Projets ouverts</h1>
              <p className="mt-3 text-base leading-relaxed text-ink-soft">
                Publiés par des clients d&apos;Afrique francophone. Chaque projet accepte un nombre limité
                d&apos;offres : quand les places sont prises, il se ferme.
              </p>
            </div>
            <form action="/projets" role="search" className="w-full lg:max-w-sm">
              {category ? <input type="hidden" name="category" value={category.slug} /> : null}
              {sort !== "recent" ? <input type="hidden" name="sort" value={sort} /> : null}
              <label className="flex min-h-12 items-center gap-2.5 rounded-ctl border border-line-strong bg-surface px-3.5 focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)]">
                <Search className="size-5 shrink-0 text-muted" />
                <span className="sr-only">Rechercher un projet</span>
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  placeholder="Logo, site, React, Wave…"
                  className="w-full bg-transparent text-base text-ink outline-none placeholder:text-muted/80"
                />
              </label>
            </form>
          </div>

          {/* Téléphone et tablette : catégories en rangée qui défile */}
          <nav aria-label="Catégories" className="-mx-5 mt-8 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:hidden">
            {filters.map((item) => {
              const current = item.slug === category?.slug;
              return (
                <Link
                  key={item.name}
                  href={href({ category: item.slug, q, sort })}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[15px] font-medium press",
                    current ? "border-ink bg-ink text-paper" : "border-line-strong bg-surface text-ink",
                  )}
                >
                  {item.name}
                  <span className={cn("tnum text-[13px]", current ? "text-paper/70" : "text-muted")}>{item.count}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-6 grid gap-10 lg:mt-12 lg:grid-cols-[220px_minmax(0,1fr)]">
            <aside className="hidden lg:block">
              <div className="sticky top-24 space-y-8">
                <nav aria-label="Catégories">
                  <ul className="flex flex-col gap-0.5">
                    {filters.map((item) => {
                      const current = item.slug === category?.slug;
                      return (
                        <li key={item.name}>
                          <Link
                            href={href({ category: item.slug, q, sort })}
                            aria-current={current ? "page" : undefined}
                            className={cn(
                              "flex min-h-11 items-center justify-between gap-3 rounded-ctl px-3 text-[15px] font-medium transition-colors duration-150",
                              current ? "bg-ink text-paper" : "text-ink-soft hover:bg-ink/5 hover:text-ink",
                              !current && item.count === 0 && "text-muted",
                            )}
                          >
                            <span className="truncate">{item.name}</span>
                            <span className={cn("tnum text-[13px]", current ? "text-paper/70" : "text-muted")}>{item.count}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </nav>
              </div>
            </aside>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <p className="text-[15px] text-ink-soft" aria-live="polite">
                  <strong className="tnum font-medium text-ink">{projects.length}</strong>{" "}
                  {projects.length > 1 ? "projets" : "projet"}
                  {category ? ` en ${category.name.toLowerCase()}` : ""}
                  {q ? ` pour « ${q} »` : ""}
                </p>
                <nav aria-label="Trier" className="-mr-3 flex items-center">
                  {sorts.map((item) => (
                    <Link
                      key={item.value}
                      href={href({ category: category?.slug, q, sort: item.value })}
                      aria-current={sort === item.value ? "true" : undefined}
                      className={cn(
                        "flex min-h-11 items-center rounded-ctl px-3 text-[15px] font-medium transition-colors duration-150",
                        sort === item.value ? "text-ink underline decoration-2 underline-offset-[6px]" : "text-muted hover:text-ink",
                      )}
                    >
                      {item.label}
                    </Link>
                  ))}
                </nav>
              </div>

              {projects.length === 0 ? (
                <div className="mt-4 rounded-card border border-line bg-surface px-6 py-10">
                  <p className="text-lg text-ink">Aucun projet ne correspond.</p>
                  <p className="mt-2 max-w-md text-base text-ink-soft">
                    Essayez un mot plus court ou une autre catégorie. Les nouveaux projets arrivent chaque semaine.
                  </p>
                  <TextLink href="/projets" className="mt-2">Voir tous les projets</TextLink>
                </div>
              ) : (
                <ol className="mt-4 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                  {projects.map((project) => {
                    const state = projectState(project);
                    const categoryName = categories.find((item) => item.slug === project.categorySlug)?.name;
                    return (
                      <li key={project.id}>
                        <Link
                          href={`/projets/${project.slug}`}
                          className="group grid gap-4 px-5 py-6 transition-colors duration-150 hover:bg-paper sm:px-7 md:grid-cols-[minmax(0,1fr)_232px] md:gap-8"
                        >
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-muted">
                              {categoryName ? `${categoryName}, ` : ""}publié le {formatDate(project.publishedAt)}
                              {countries.get(project.clientId) ? ` · client : ${countries.get(project.clientId)}` : ""}
                            </p>
                            <h2 className="mt-1.5 text-[22px] leading-snug text-ink group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                              {project.title}
                            </h2>
                            <p className="mt-2 line-clamp-2 max-w-[62ch] text-base leading-relaxed text-ink-soft">
                              {project.description}
                            </p>
                            {project.skills.length ? (
                              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Compétences">
                                {project.skills.slice(0, 4).map((skill) => (
                                  <li key={skill} className="rounded-full bg-sand px-2.5 py-1 text-[13px] font-medium text-ink-soft">
                                    {skill}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </div>

                          <div className="flex flex-col gap-3 border-t border-line pt-4 md:border-l md:border-t-0 md:pl-8 md:pt-1">
                            <p className="font-display tnum text-[24px] leading-tight text-ink">
                              {formatMoney(project.budgetMax, project.currency)}
                              <span className="mt-1 block font-sans text-[13px] tracking-normal text-muted">
                                à partir de {formatMoney(project.budgetMin, project.currency)}
                              </span>
                            </p>
                            <p className="text-[15px] text-ink-soft">Livraison en {project.deadlineDays} jours</p>
                            <SlotMeter taken={project.quotesCount} max={project.maxQuotes} />
                            {!state.acceptsQuotes ? (
                              <div>
                                <StatusPill tone={state.tone}>{state.label}</StatusPill>
                              </div>
                            ) : null}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        </div>
      </div>
    </SiteFrame>
  );
}
