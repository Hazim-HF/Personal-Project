import type { Metadata } from "next";
import { API_BASE, type PublicCard } from "@/lib/api";
import EkadPage from "./EkadPage";

// Public e-kad. Fetched on the server so the shared link gets a proper
// WhatsApp/Telegram preview (title and description) and the first paint
// already has the card.
async function loadCard(slug: string, token?: string): Promise<PublicCard | null> {
  const query = token ? `?g=${encodeURIComponent(token)}` : "";
  try {
    const res = await fetch(`${API_BASE}/api/public/kad/${encodeURIComponent(slug)}${query}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as PublicCard;
  } catch {
    return null;
  }
}

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ g?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadCard(slug);
  if (!data) return { title: "Walimah", robots: { index: false } };

  const { brideName, groomName } = data.couple;
  const title = `${data.card.content.title || "Walimatul Urus"}: ${brideName} & ${groomName}`;
  const firstEvent = data.card.content.events.find((e) => e.date);
  const description = [firstEvent?.date, firstEvent?.venue].filter(Boolean).join(" · ") || "E-Kad jemputan perkahwinan";
  return {
    title,
    description,
    // Invitations are shared privately; keep them out of search engines.
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website" },
  };
}

export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params;
  const { g } = await searchParams;
  const token = typeof g === "string" ? g : undefined;
  const data = await loadCard(slug, token);
  return <EkadPage data={data} slug={slug} token={token} />;
}
