import type { Metadata } from 'next';
import GoCollectionLanding from '@/components/GoCollectionLanding';
import { decodeCollectionShareParam, CollectionShareItem } from '@/lib/share';
import { safeUrl } from '@/lib/safeUrl';

interface GoCollectionSearchParams {
  c?: string; // قايمة القطع مكودة base64 (JSON) — راجع buildCollectionShareUrl في src/lib/share.ts
}

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

// بنفلتر أي قطعة رابطها مش http/https أو صورتها مش رابط سليم — نفس
// منطق /go العادي، عشان القيم دي بتتحط كـ href/src مباشرة.
function sanitizeItems(items: CollectionShareItem[]): CollectionShareItem[] {
  return items
    .map((item) => {
      const url = safeUrl(item.u);
      if (!url) return null;
      const image = item.i ? safeUrl(item.i) : null;
      const clean: CollectionShareItem = { u: url };
      if (item.n) clean.n = item.n.slice(0, 200);
      if (item.p != null && Number.isFinite(item.p)) clean.p = item.p;
      if (item.c) clean.c = item.c.slice(0, 10);
      if (item.s) clean.s = item.s.slice(0, 100);
      if (image) clean.i = image;
      return clean;
    })
    .filter((item): item is CollectionShareItem => item !== null);
}

async function readParams(searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<GoCollectionSearchParams> {
  const sp = await searchParams;
  return { c: firstParam(sp.c) ?? undefined };
}

function decodeItems(raw: string | undefined): CollectionShareItem[] {
  if (!raw) return [];
  return sanitizeItems(decodeCollectionShareParam(raw));
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const params = await readParams(searchParams);
  const items = decodeItems(params.c);
  const count = items.length;
  const firstImage = items.find((item) => !!item.i)?.i;

  const title = count > 0 ? `${count} pieces shared with you — Zeno` : 'Zeno — Search by image, not words';
  const description =
    count > 0
      ? `Someone shared ${count} piece${count === 1 ? '' : 's'} they found on Zeno. Tap to see them, or try the Zeno app.`
      : 'Search for any clothing item by photo and find it across stores in Egypt in seconds.';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: firstImage ? [{ url: firstImage }] : undefined,
    },
    twitter: {
      card: firstImage ? 'summary_large_image' : 'summary',
      title,
      description,
    },
  };
}

export default async function GoCollectionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await readParams(searchParams);
  const items = decodeItems(params.c);

  return <GoCollectionLanding items={items} />;
}
