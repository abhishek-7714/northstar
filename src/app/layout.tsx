import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import Providers, { type StaticData } from "@/components/Providers";
import Shell from "@/components/Shell";
import { getAtlassianData } from "@/lib/integrations/atlassian";
import { ASSUMPTIONS } from "@/lib/seed/company";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  title: "Northstar: executive intelligence",
  description: "What changed in the world, what matters to your company, and what to do next.",
  icons: { icon: "/favicon.svg" },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const atlassian = await getAtlassianData();
  const data: StaticData = {
    assumptionSeeds: ASSUMPTIONS,
    atlassian: {
      mode: atlassian.mode, site: atlassian.site, syncedAt: atlassian.syncedAt, error: atlassian.error,
      pages: atlassian.pages, epics: atlassian.epics, decisions: atlassian.decisions, verification: atlassian.verification, spaces: atlassian.spaces, write: atlassian.write,
    },
  };
  return (
    <html lang="en" className={manrope.variable}>
      <body>
        <Providers data={data}>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
