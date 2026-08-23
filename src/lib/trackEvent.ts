import { getDeviceId } from './deviceId';
import { getPlatform, isStandalone } from './pwa';

export type TrackEventType =
  | 'install_prompt_available'
  | 'install_accepted'
  | 'install_dismissed'
  | 'installed'
  | 'manual_instructions_shown'
  | 'manual_install_confirmed'
  | 'standalone_session'
  | 'share_native'
  | 'share_link_copied'
  | 'share_landing_view'
  | 'share_landing_install_click'
  | 'share_landing_skip_click'
  | 'share_winner_native'
  | 'share_winner_copied'
  | 'share_collection_native'
  | 'share_collection_copied'
  | 'collection_landing_view'
  | 'collection_landing_install_click'
  | 'collection_landing_item_click'
  | 'camera_opened'
  | 'gallery_selected'
  | 'search_performed'
  | 'active_ping';

// إرسال "fire-and-forget" — لو فشل الطلب (نت ضعيف، السيرفر واقع...)
// مانعملش أي حاجة، التتبع الإحصائي مايستاهلش يعطّل أو يبطّئ تجربة
// المستخدم أو يظهر له أي خطأ.
//
// metadata: سياق إضافي اختياري خاص بالحدث (زي مصدر البحث كاميرا/معرض،
// أو عدد النتائج) — بيتبعت لعمود jsonb في app_events. اتقصّت بحد أقصى
// عشان مانبعتش حاجة تقيلة عن طريق الغلط؛ لو تعدّى الحد بنسيبها فاضية
// بدل ما نمنع الحدث نفسه من الاتبعات.
type EventMetadata = Record<string, string | number | boolean | null>;
const MAX_METADATA_BYTES = 500;

export function trackEvent(eventType: TrackEventType, locale?: string, metadata?: EventMetadata) {
  if (typeof window === 'undefined') return;

  const deviceId = getDeviceId();
  if (!deviceId) return;

  let safeMetadata: EventMetadata | undefined = metadata;
  if (metadata) {
    try {
      if (JSON.stringify(metadata).length > MAX_METADATA_BYTES) safeMetadata = undefined;
    } catch {
      safeMetadata = undefined;
    }
  }

  const body = JSON.stringify({
    device_id: deviceId,
    event_type: eventType,
    platform: getPlatform(),
    locale: locale || document.documentElement.lang || '',
    display_mode: isStandalone() ? 'standalone' : 'browser',
    metadata: safeMetadata,
  });

  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/track', blob);
      return;
    }
  } catch {
    /* fall through to fetch */
  }

  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {
    /* noop — تتبّع إحصائي بس */
  });
}