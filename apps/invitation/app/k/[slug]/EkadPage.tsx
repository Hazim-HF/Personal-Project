"use client";

import type { PublicCard } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import EkadView from "@/app/components/EkadView";

export default function EkadPage({ data, slug, token }: { data: PublicCard | null; slug: string; token?: string }) {
  const { t } = useLang();

  if (!data) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 text-center">
        <p className="font-script text-5xl text-plum">Walimah</p>
        <h1 className="mt-6 font-serif text-2xl text-ink-strong">{t("card.notFound")}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t("card.notFoundHelp")}</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen">
      <EkadView
        mode="public"
        token={token}
        data={{
          slug,
          theme: data.card.theme,
          content: data.card.content,
          couple: data.couple,
          wishes: data.wishes,
          gifts: data.gifts,
          guest: data.guest,
          rsvpOpen: data.rsvpOpen,
        }}
      />
    </main>
  );
}
