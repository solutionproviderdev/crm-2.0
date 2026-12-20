/**
 * Public-facing facts about the business. Single source of truth for the
 * public pages, JSON-LD, llms.txt, the Markdown views, WebMCP tools and the
 * MCP endpoint, so they can never disagree with each other.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://quote.solutionprovider.com.bd"
).replace(/\/$/, "");

export const COMPANY = {
  name: "Solution Provider",
  description:
    "Solution Provider is a Dhaka-based interior design and factory operations company. This portal is its internal quotation and CRM system for leads, projects, quotations and payments.",
  email: "info@solutionprovider.com.bd",
  telephone: "+8801949654499",
  telephoneDisplay: "01949-654499",
  address: {
    streetAddress: "Plot# 119/B (3rd Floor), Love Road, Tejgaon Industrial Area",
    addressLocality: "Dhaka",
    postalCode: "1208",
    addressCountry: "BD",
  },
  logo: `${SITE_URL}/image/FLAT_LOGO.png`,
  /**
   * External profiles that confirm this is the same entity (schema.org sameAs).
   * Add the real Facebook / LinkedIn / Google Business URLs here — they flow
   * into the JSON-LD automatically.
   */
  sameAs: ["https://solutionprovider.com.bd"] as string[],
} as const;

export const COMPANY_ADDRESS_LINE = `${COMPANY.address.streetAddress}, ${COMPANY.address.addressLocality}-${COMPANY.address.postalCode}, Bangladesh`;

/** First path segments that require a signed-in user. Everything else is public or a 404. */
export const PROTECTED_PREFIXES = [
  "dashboard",
  "calendar",
  "chat",
  "clients",
  "leads",
  "meetings",
  "payments",
  "pipeline",
  "products",
  "projects",
  "quotations",
  "reminders",
  "reports",
  "settings",
  "transform",
  "users",
  "utility",
  "workspace",
  "api",
] as const;
