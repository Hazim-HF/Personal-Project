import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Amiri, Cormorant_Garamond, Geist, Geist_Mono, Great_Vibes } from "next/font/google";
import "./globals.css";
import ThemeToggle from "@/app/components/ThemeToggle";
import { themeScript } from "@/lib/theme-script";
import { LangProvider, type Lang } from "@/lib/i18n";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Card typography: serif for names/headings, script for flourishes, Amiri for Arabic.
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const greatVibes = Great_Vibes({
  variable: "--font-great-vibes",
  subsets: ["latin"],
  weight: "400",
});

const amiri = Amiri({
  variable: "--font-amiri",
  subsets: ["arabic"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Walimah: Wedding Planner & E-Kad",
  description: "Plan your Malay wedding (checklist, budget, guests & RSVP) and share a beautiful e-kad.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang: Lang = (await cookies()).get("lang")?.value === "en" ? "en" : "ms";

  return (
    <html
      lang={lang}
      className={`${geistSans.variable} ${geistMono.variable} ${cormorant.variable} ${greatVibes.variable} ${amiri.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <LangProvider initialLang={lang}>{children}</LangProvider>
        <ThemeToggle />
      </body>
    </html>
  );
}
