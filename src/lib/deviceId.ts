const DEVICE_ID_KEY = 'zeno-device-id';

// معرّف عشوائي مجهول للجهاز — مش مربوط بأي حساب أو بيانات شخصية.
// بيتولد مرة واحدة ويتخزن في localStorage عشان نقدر نميّز بين
// "زيارة جديدة" و"نفس الجهاز رجع تاني" وقت التحليل، من غير ما نعرف
// مين الشخص ده.
export function getDeviceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let id = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}
