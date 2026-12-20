import { COMPANY, COMPANY_ADDRESS_LINE, SITE_URL } from "./config";

export type PublicSlug = "home" | "about" | "contact" | "terms" | "privacy";

export interface PublicPageContent {
  slug: PublicSlug;
  path: string;
  /** Short label for navigation and link lists. */
  label: string;
  /** <title> text. */
  title: string;
  description: string;
  /** The single <h1>. */
  h1: string;
  sections: { heading: string; paragraphs: string[] }[];
}

export const PUBLIC_PAGES: PublicPageContent[] = [
  {
    slug: "home",
    path: "/",
    label: "Home",
    title: "Solution Provider — Quotation & CRM Portal",
    description:
      "Quotation and CRM portal of Solution Provider, an interior design and factory operations company in Dhaka, Bangladesh.",
    h1: "Solution Provider Quotation & CRM Portal",
    sections: [
      {
        heading: "What this site is",
        paragraphs: [
          "This is the quotation and customer-management portal of Solution Provider, an interior design and factory operations company based in Dhaka, Bangladesh.",
          "The team uses it to manage leads, meetings, projects, product catalogue, quotations and payments in one place.",
        ],
      },
      {
        heading: "Who can sign in",
        paragraphs: [
          "The working areas of the portal are private and available to Solution Provider staff only. Customers who need a quotation or want to start a project should contact the team using the details on the contact page.",
        ],
      },
    ],
  },
  {
    slug: "about",
    path: "/about",
    label: "About",
    title: "About Solution Provider",
    description:
      "About Solution Provider: an interior design and factory operations company in Tejgaon Industrial Area, Dhaka, Bangladesh.",
    h1: "About Solution Provider",
    sections: [
      {
        heading: "Who we are",
        paragraphs: [
          "Solution Provider is an interior design and factory operations company based in the Tejgaon Industrial Area of Dhaka, Bangladesh.",
        ],
      },
      {
        heading: "What this portal does",
        paragraphs: [
          "The portal is our internal system for tracking sales leads, scheduling meetings, building product-based quotations, following projects through delivery and recording payments.",
        ],
      },
      {
        heading: "Where to find us",
        paragraphs: [COMPANY_ADDRESS_LINE],
      },
    ],
  },
  {
    slug: "contact",
    path: "/contact",
    label: "Contact",
    title: "Contact Solution Provider",
    description:
      "Phone, email and office address of Solution Provider in Tejgaon Industrial Area, Dhaka.",
    h1: "Contact Solution Provider",
    sections: [
      {
        heading: "Reach the team",
        paragraphs: [
          `Email: ${COMPANY.email}`,
          `Phone: ${COMPANY.telephoneDisplay}`,
        ],
      },
      {
        heading: "Office address",
        paragraphs: [COMPANY_ADDRESS_LINE],
      },
    ],
  },
  {
    slug: "terms",
    path: "/terms",
    label: "Terms",
    title: "Terms of Use — Solution Provider",
    description: "Terms governing use of the Solution Provider quotation and CRM portal.",
    h1: "Terms of Use",
    sections: [
      {
        heading: "Authorised use",
        paragraphs: [
          "The portal is provided to Solution Provider staff and authorised partners. Accounts are personal and must not be shared.",
          "You agree to use the portal only for legitimate business purposes of Solution Provider and to keep customer and pricing information confidential.",
        ],
      },
      {
        heading: "Quotations",
        paragraphs: [
          "Quotations issued through the portal are offers by Solution Provider valid only for the period and scope stated on the quotation document. Prices and availability may change after that period.",
        ],
      },
      {
        heading: "Changes and contact",
        paragraphs: [
          `We may update these terms from time to time. Questions can be sent to ${COMPANY.email}.`,
        ],
      },
    ],
  },
  {
    slug: "privacy",
    path: "/privacy",
    label: "Privacy",
    title: "Privacy Policy — Solution Provider",
    description: "How Solution Provider handles personal information in its quotation and CRM portal.",
    h1: "Privacy Policy",
    sections: [
      {
        heading: "What we collect",
        paragraphs: [
          "We store the business contact details customers give us (name, phone, email, project address) and the records of our dealings with them: meetings, quotations, projects and payments.",
        ],
      },
      {
        heading: "How we use it",
        paragraphs: [
          "Information is used only to prepare quotations, deliver projects, take payments and keep in touch about the work. We do not sell personal information.",
        ],
      },
      {
        heading: "Your choices",
        paragraphs: [
          `To ask what we hold about you, or to have it corrected or removed, contact ${COMPANY.email}.`,
        ],
      },
    ],
  },
];

export function getPage(slug: string): PublicPageContent | undefined {
  return PUBLIC_PAGES.find((p) => p.slug === slug);
}

export function absoluteUrl(path: string): string {
  return path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/** Markdown view of a public page, served to agents that send Accept: text/markdown. */
export function pageToMarkdown(page: PublicPageContent): string {
  const lines: string[] = [`# ${page.h1}`, "", `> ${page.description}`, ""];
  for (const s of page.sections) {
    lines.push(`## ${s.heading}`, "");
    for (const p of s.paragraphs) lines.push(p, "");
  }
  lines.push(
    "## Contact",
    "",
    `- Email: [${COMPANY.email}](mailto:${COMPANY.email})`,
    `- Phone: [${COMPANY.telephoneDisplay}](tel:${COMPANY.telephone})`,
    `- Address: ${COMPANY_ADDRESS_LINE}`,
    "",
    "## Pages",
    "",
    ...PUBLIC_PAGES.map((p) => `- [${p.label}](${absoluteUrl(p.path)})`),
    ""
  );
  return lines.join("\n");
}

export function llmsTxt(): string {
  const home = PUBLIC_PAGES[0];
  return [
    `# ${COMPANY.name}`,
    "",
    `> ${COMPANY.description}`,
    "",
    "The working areas of this site (leads, projects, quotations, payments) require a staff login and are not intended for agents. The public pages below describe the business and how to contact it.",
    "",
    "## Pages",
    "",
    ...PUBLIC_PAGES.map((p) => `- [${p.label}](${absoluteUrl(p.path)}): ${p.description}`),
    "",
    "## Machine-readable resources",
    "",
    `- [Sitemap](${SITE_URL}/sitemap.xml): every public page`,
    `- [MCP server card](${SITE_URL}/.well-known/mcp/server-card.json): read-only MCP endpoint describing the business`,
    `- [Homepage as Markdown](${SITE_URL}/md/${home.slug}): Markdown version of the homepage`,
    "",
    "## Contact",
    "",
    `- Email: ${COMPANY.email}`,
    `- Phone: ${COMPANY.telephoneDisplay}`,
    `- Address: ${COMPANY_ADDRESS_LINE}`,
    "",
  ].join("\n");
}

export function jsonLd() {
  const org = {
    "@type": ["Organization", "LocalBusiness"],
    "@id": `${SITE_URL}/#organization`,
    name: COMPANY.name,
    description: COMPANY.description,
    url: `${SITE_URL}/`,
    logo: COMPANY.logo,
    image: COMPANY.logo,
    email: COMPANY.email,
    telephone: COMPANY.telephone,
    address: { "@type": "PostalAddress", ...COMPANY.address },
    areaServed: { "@type": "Country", name: "Bangladesh" },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      email: COMPANY.email,
      telephone: COMPANY.telephone,
      availableLanguage: ["en", "bn"],
    },
    sameAs: COMPANY.sameAs,
  };
  const website = {
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: `${SITE_URL}/`,
    name: "Solution Provider Quotation & CRM Portal",
    inLanguage: "en",
    publisher: { "@id": org["@id"] },
  };
  const webpage = {
    "@type": "WebPage",
    "@id": `${SITE_URL}/#webpage`,
    url: `${SITE_URL}/`,
    name: PUBLIC_PAGES[0].title,
    description: PUBLIC_PAGES[0].description,
    isPartOf: { "@id": website["@id"] },
    about: { "@id": org["@id"] },
  };
  const contactPage = {
    "@type": "ContactPage",
    "@id": `${SITE_URL}/contact#webpage`,
    url: `${SITE_URL}/contact`,
    name: "Contact Solution Provider",
    isPartOf: { "@id": website["@id"] },
  };
  const aboutPage = {
    "@type": "AboutPage",
    "@id": `${SITE_URL}/about#webpage`,
    url: `${SITE_URL}/about`,
    name: "About Solution Provider",
    isPartOf: { "@id": website["@id"] },
  };
  return { "@context": "https://schema.org", "@graph": [org, website, webpage, aboutPage, contactPage] };
}
