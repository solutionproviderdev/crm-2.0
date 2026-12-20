import Link from "next/link";
import { COMPANY, COMPANY_ADDRESS_LINE } from "@/lib/site/config";
import { PUBLIC_PAGES } from "@/lib/site/content";
import { WebMcpTools } from "@/components/site/WebMcpTools";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <WebMcpTools />
      <header className="border-b border-border">
        <nav
          aria-label="Main"
          className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4"
        >
          <Link href="/" className="font-semibold">
            {COMPANY.name}
          </Link>
          {PUBLIC_PAGES.filter((p) => p.slug === "about" || p.slug === "contact").map((p) => (
            <Link key={p.slug} href={p.path} className="text-sm text-muted-foreground hover:text-foreground">
              {p.label}
            </Link>
          ))}
          <Link href="/login" className="ml-auto text-sm font-medium">
            Staff login
          </Link>
        </nav>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-6 py-6 text-sm text-muted-foreground">
          <p>{COMPANY_ADDRESS_LINE}</p>
          <p>
            <a href={`mailto:${COMPANY.email}`} className="underline">
              {COMPANY.email}
            </a>
            {" · "}
            <a href={`tel:${COMPANY.telephone}`} className="underline">
              {COMPANY.telephoneDisplay}
            </a>
          </p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1">
            {PUBLIC_PAGES.filter((p) => p.slug !== "home").map((p) => (
              <Link key={p.slug} href={p.path} className="hover:text-foreground">
                {p.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
