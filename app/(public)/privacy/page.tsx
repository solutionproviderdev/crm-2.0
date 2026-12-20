import type { Metadata } from "next";
import { PublicPage } from "@/components/site/PublicPage";
import { getPage } from "@/lib/site/content";

const page = getPage("privacy")!;

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: page.path },
};

export default function Page() {
  return <PublicPage page={page} />;
}
