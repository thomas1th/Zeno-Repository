import { Serwist, NetworkOnly, StaleWhileRevalidate, CacheFirst, NetworkFirst, ExpirationPlugin } from 'serwist';

declare const self: ServiceWorkerGlobalScope & {
  readonly __SW_MANIFEST: readonly string[];
};

type FetchMatcherArgs = { url: URL; request: Request };

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: {
    cleanupOutdatedCaches: true,
    concurrency: 10,
  },
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ url }: FetchMatcherArgs) => url.pathname.startsWith('/api/'),
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ url }: FetchMatcherArgs) => url.origin === 'https://fonts.googleapis.com',
      handler: new StaleWhileRevalidate({
        cacheName: 'google-fonts-stylesheets',
      }),
    },
    {
      matcher: ({ url }: FetchMatcherArgs) => url.origin === 'https://fonts.gstatic.com',
      handler: new CacheFirst({
        cacheName: 'google-fonts-webfonts',
        plugins: [
          new ExpirationPlugin({
            maxEntries: 30,
            maxAgeSeconds: 60 * 60 * 24 * 365,
          }),
        ],
      }),
    },
    {
      matcher: ({ request }: FetchMatcherArgs) =>
        request.destination === 'image' || request.destination === 'font' || request.destination === 'style' || request.destination === 'script',
      handler: new CacheFirst({
        cacheName: 'static-assets',
        plugins: [
          new ExpirationPlugin({
            maxEntries: 80,
            maxAgeSeconds: 60 * 60 * 24 * 30,
          }),
        ],
      }),
    },
    {
      matcher: ({ request }: FetchMatcherArgs) => request.mode === 'navigate',
      handler: new NetworkFirst({
        cacheName: 'pages',
        plugins: [
          new ExpirationPlugin({
            maxEntries: 20,
            maxAgeSeconds: 60 * 60 * 24 * 7,
          }),
        ],
      }),
    },
  ],
});

// اسم ومفتاح الـ Cache اللي بنستخدمه لتمرير الصورة المشاركة من الـ Service
// Worker (اللي بيستقبل POST من الـ Share Sheet) لصفحة الـ Client (اللي
// بتقرأها وتبدأ البحث). لازم يتطابقوا مع القيم في useShareTarget.ts.
const SHARE_CACHE_NAME = 'share-target-shared';
const SHARE_CACHE_KEY = '/shared-image';

self.addEventListener('fetch', (event: Event) => {
  const fetchEvent = event as FetchEvent;
  const url = new URL(fetchEvent.request.url);

  // متصفحات الأندرويد بتبعت الصورة المشاركة كـ POST multipart/form-data
  // لعنوان الـ action اللي حددناه في manifest.json (share_target). لازم
  // الـ Service Worker يمسك الطلب ده لأنه مش endpoint حقيقي على السيرفر.
  if (fetchEvent.request.method === 'POST' && url.pathname === '/share-target') {
    fetchEvent.respondWith(handleShareTarget(fetchEvent));
  }
});

async function handleShareTarget(event: FetchEvent): Promise<Response> {
  try {
    const formData = await event.request.formData();
    const file = formData.get('image');

    if (file instanceof File && file.size > 0) {
      const cache = await self.caches.open(SHARE_CACHE_NAME);
      await cache.put(
        SHARE_CACHE_KEY,
        new Response(file, {
          headers: {
            'Content-Type': file.type || 'image/jpeg',
            'X-Shared-File-Name': encodeURIComponent(file.name || 'shared-image.jpg'),
          },
        }),
      );
    }
  } catch {
    // لو حصل أي خطأ في قراءة الصورة، منسيبش المستخدم عالق على صفحة فاضية
    // ونكمل التوجيه لصفحة البداية عادي من غير صورة.
  }

  // 303 عشان نحول الـ POST لـ GET عادي على الصفحة الرئيسية.
  return Response.redirect('/?shared=1', 303);
}

self.addEventListener('install', (event: ExtendableEvent) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  const data = (event as unknown as MessageEvent).data;
  if (typeof data === 'string' && data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

serwist.addEventListeners();
export type {};
