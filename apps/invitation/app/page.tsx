"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getMe, type EkadContent } from "@/lib/api";
import { LangToggle, useLang } from "@/lib/i18n";
import EkadView from "@/app/components/EkadView";

// Sample card shown on the landing page (placeholder couple, nothing saved).
const SAMPLE: EkadContent = {
  title: "Walimatul Urus",
  opening: "Bismillahirrahmanirrahim",
  hosts: "Encik Ahmad bin Ali\n&\nPuan Siti binti Hassan",
  invitationText: "Dengan segala hormatnya kami mempersilakan tuan/puan ke majlis perkahwinan puteri kami",
  closing: "Semoga kehadiran anda menyerikan majlis kami.",
  dressCode: "Pastel",
  musicUrl: "",
  events: [
    {
      id: "sample",
      name: "Majlis Resepsi",
      date: "2027-04-24",
      startTime: "11:00",
      endTime: "16:00",
      venue: "Dewan Seri Melati",
      address: "Shah Alam, Selangor",
      mapsUrl: "",
      wazeUrl: "",
    },
  ],
  contacts: [],
  salamKaut: { enabled: false, bankName: "", accountName: "", accountNumber: "", qrImageUrl: "" },
  rsvp: { enabled: true, deadline: "", maxPax: 5 },
  wishesEnabled: false,
  giftsEnabled: false,
};

export default function LandingPage() {
  const { t } = useLang();
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  // Signed-in couples go straight to their planner.
  useEffect(() => {
    getMe()
      .then(() => router.replace("/planner"))
      .catch(() => setChecking(false));
  }, [router]);

  const features = [t("landing.f1"), t("landing.f2"), t("landing.f3"), t("landing.f4")];

  return (
    <main className="min-h-screen bg-paper">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="font-script text-4xl leading-none text-plum">{t("app.name")}</span>
        <LangToggle />
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 pb-16 pt-6 lg:grid-cols-2">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-lavender">{t("app.tagline")}</p>
          <h1 className="mt-3 font-serif text-5xl leading-tight text-ink-strong">{t("landing.title")}</h1>
          <p className="mt-4 text-lg leading-8 text-ink">{t("landing.subtitle")}</p>
          <ul className="mt-6 space-y-2">
            {features.map((f) => (
              <li key={f} className="flex items-start gap-2 text-ink">
                <span className="mt-0.5 text-gold">✦</span>
                {f}
              </li>
            ))}
          </ul>
          <Link
            href={checking ? "/planner" : "/login?next=/planner"}
            className="mt-8 inline-block rounded-full bg-lavender px-8 py-3.5 font-semibold text-white shadow-lg transition hover:opacity-90 dark:text-paper"
          >
            {t("landing.cta")} →
          </Link>
        </div>

        <div className="relative mx-auto h-[640px] w-full max-w-[360px] overflow-hidden rounded-[2.5rem] border-[6px] border-ink-strong/80 shadow-2xl">
          <EkadView
            mode="preview"
            data={{
              slug: "contoh",
              theme: "lavender",
              content: SAMPLE,
              couple: { brideName: "Aisyah", groomName: "Adam", weddingDate: "2027-04-24" },
              wishes: [],
              gifts: [],
              guest: null,
              rsvpOpen: true,
            }}
          />
        </div>
      </section>
    </main>
  );
}
