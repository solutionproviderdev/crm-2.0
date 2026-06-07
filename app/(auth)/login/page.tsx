import { getSiteSettings } from "@/app/actions/settings";
import type { SiteSettings } from "@/lib/types";
import LoginPageClient from "./LoginPageClient";

const DEFAULT_SETTINGS: SiteSettings = {
  id: "main",
  company_name: "Solution Provider",
  brand_logo_url: "/image/FLAT_LOGO.png",
  primary_color: "#046288",
  secondary_color: "#034e6d",
  updated_at: "",
};

export default async function LoginPage() {
  const settingsResult = await getSiteSettings();
  const settings = settingsResult.success
    ? {
        ...DEFAULT_SETTINGS,
        ...settingsResult.data,
        brand_logo_url: settingsResult.data.brand_logo_url || DEFAULT_SETTINGS.brand_logo_url,
      }
    : DEFAULT_SETTINGS;

  return <LoginPageClient settings={settings} />;
}
