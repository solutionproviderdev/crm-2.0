import { PUBLIC_PAGES, getPage, pageToMarkdown } from "@/lib/site/content";

export function generateStaticParams() {
  return PUBLIC_PAGES.map((p) => ({ slug: p.slug }));
}

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const page = getPage(slug);
  if (!page) return new Response("Not found", { status: 404 });
  return new Response(pageToMarkdown(page), {
    headers: { "Content-Type": "text/markdown; charset=utf-8", Vary: "Accept" },
  });
}
