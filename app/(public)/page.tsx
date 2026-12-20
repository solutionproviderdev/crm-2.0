import type { Metadata } from "next";
import { PublicPage } from "@/components/site/PublicPage";
import { getPage, jsonLd } from "@/lib/site/content";

const page = getPage("home")!;

export const metadata: Metadata = {
  title: { absolute: page.title },
  description: page.description,
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd()).replace(/</g, "\\u003c") }}
      />
      <PublicPage page={page} />
    </>
  );
}
