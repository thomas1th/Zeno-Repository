import type { Metadata } from 'next';
import GoLanding from '@/components/GoLanding';
import { safeUrl } from '@/lib/safeUrl';

interface GoSearchParams {
  u?: string; // رابط المنتج الأصلي عند المتجر
  n?: string; // اسم المنتج
  pr?: string; // السعر (رقم كنص)
  cur?: string; // العملة
  st?: string; // اسم المتجر
  img?: string; // صورة المنتج (لمعاينة اللينك)
}

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

async function readParams(searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<GoSearchParams> {
  const sp = await searchParams;
  return {
    u: firstParam(sp.u) ?? undefined,
    n: firstParam(sp.n) ?? undefined,
    pr: firstParam(sp.pr) ?? undefined,
    cur: firstParam(sp.cur) ?? undefined,
    st: firstParam(sp.st) ?? undefined,
    img: firstParam(sp.img) ?? undefined,
  };
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const params = await readParams(searchParams);
  const name = params.n?.trim();
  const image = safeUrl(params.img ?? null);

  const title = name ? `${name} — Zeno` : 'Zeno — Search by image, not words';
  const description = name
    ? `Found on Zeno${params.st ? ` at ${params.st}` : ''}. Tap to see the product, or try the Zeno app.`
    : 'Search for any clothing item by photo and find it across stores in Egypt in seconds.';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: image ? [{ url: image }] : undefined,
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
    },
  };
}

export default async function GoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await readParams(searchParams);

  return (
    <GoLanding
      productUrl={safeUrl(params.u ?? null)}
      name={params.n?.trim() || null}
      price={params.pr?.trim() || null}
      currency={params.cur?.trim() || null}
      store={params.st?.trim() || null}
      image={safeUrl(params.img ?? null)}
    />
  );
}
