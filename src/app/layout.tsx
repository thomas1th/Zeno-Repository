import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import { Inter, IBM_Plex_Mono, Cairo } from 'next/font/google';
import './globals.css';
import { LocaleProvider } from '@/lib/LocaleContext';
import type { Locale } from '@/lib/content';

const LOCALE_COOKIE = 'zeno-locale';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['500'],
  variable: '--font-mono',
  display: 'swap',
});

// خط عربي — Cairo مقروء وحديث، وبيدعم أوزان كتير قريبة من شكل Inter
// عشان الاتنين يبانوا متناسقين مع بعض في نفس التطبيق
const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-arabic',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://shopzeno.vercel.app'),
  title: 'Zeno — Search by image, not words',
  description: 'Search for any clothing item by photo and find it across stores in Egypt in seconds.',
  applicationName: 'Zeno',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Zeno',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/icons/icon-192.png',
    shortcut: '/favicon.ico',
  },
  other: {
    'mobile-web-app-capable': 'yes',
    // بيمنع كروم من إظهار شريط/نافذة "ترجمة الصفحة" فوق التطبيق. من غيرها،
    // كروم ممكن يحس إن لغة الصفحة مختلفة عن لغة الجهاز ويعرض بروومبت الترجمة
    // حتى لو التطبيق شغال Standalone كـ PWA مش كتبويب متصفح عادي.
    google: 'notranslate',
  },
  // Explicit Open Graph block — required for LinkedIn (and other platforms)
  // to generate a link preview. Without this, LinkedIn's Featured-section
  // link validator rejects the URL outright ("please enter a valid link"),
  // even though an og:image was already being generated via
  // src/app/opengraph-image.tsx.
  openGraph: {
    title: 'Zeno — Search by image, not words',
    description: 'Search for any clothing item by photo and find it across stores in Egypt in seconds.',
    url: 'https://shopzeno.vercel.app',
    siteName: 'Zeno',
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Zeno — Search by image, not words',
    description: 'Search for any clothing item by photo and find it across stores in Egypt in seconds.',
  },
};

export const viewport: Viewport = {
  themeColor: '#050b1a',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

// بنحدد اللغة على السيرفر قبل ما نبعت أي HTML خالص: الأول بنشوف لو
// المستخدم سبق واختار لغة (كوكيز zeno-locale اتحطت من LocaleContext
// وقت التبديل)، ولو مفيش كوكيز، بنخمّن من هيدر Accept-Language اللي
// المتصفح بيبعته تلقائيًا. النتيجة: أول صفحة توصل للمستخدم بتبقى
// باللغة الصح من الأول، من غير "رمشة" تبديل ومن غير ما نحتاج نخبي
// المحتوى لحد ما الـ JS يشتغل.
async function detectLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;
  if (cookieLocale === 'ar' || cookieLocale === 'en') return cookieLocale;

  // Default to English unless the user explicitly chose Arabic.
  // This makes the app open in English by default even if the browser
  // sends Accept-Language: ar.
  return 'en';
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await detectLocale();
  const dir = locale === 'ar' ? 'rtl' : 'ltr';

  return (
    <html lang={locale} dir={dir} translate="no">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/icons/icon-192.png" type="image/png" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <meta name="google" content="notranslate" />
        <meta httpEquiv="Content-Language" content={locale} />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){window.__deferredInstallPrompt=undefined;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__deferredInstallPrompt=e;window.dispatchEvent(new Event('zeno-install-ready'));});if('serviceWorker'in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js',{scope:'/'}).then(function(){window.dispatchEvent(new Event('zeno-sw-ready'));}).catch(function(){});});}})();`,
          }}
        />
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className={`${inter.variable} ${ibmPlexMono.variable} ${cairo.variable}`}>
        <LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}