import type { PublicPageContent } from "@/lib/site/content";

export function PublicPage({ page }: { page: PublicPageContent }) {
  return (
    <article className="mx-auto w-full max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight">{page.h1}</h1>
      <p className="mt-3 text-muted-foreground">{page.description}</p>
      {page.sections.map((s) => (
        <section key={s.heading} className="mt-8">
          <h2 className="text-xl font-semibold">{s.heading}</h2>
          {s.paragraphs.map((p) => (
            <p key={p} className="mt-2 leading-7">
              {p}
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}
