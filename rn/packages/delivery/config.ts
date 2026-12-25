// **أيُّ التطبيقين هذا؟** — يُقال مرّةً واحدةً في أوّل ملفٍّ (`src/setup.ts`)، وما بعده يسأل هنا.

export interface AppKind {
  /** اسمُه عند الخادم، وأوّلُ كلِّ مفتاحٍ يحفظه على الهاتف */
  app: 'market' | 'merchant';
  role: 'customer' | 'merchant';
  /** الكلمةُ تحت علامة TAXO */
  brand: string;
  /** قناةُ الإشعارات كما تظهر في إعدادات الهاتف */
  channel: string;
}

let held: AppKind | null = null;

export function setApp(kind: AppKind): void {
  held = kind;
}

export function app(): AppKind {
  if (held === null) throw new Error('setApp لم يُنادَ — يُستورد src/setup قبل أيِّ ملفّ');
  return held;
}

/** أوّلُ إطلاقٍ في الأردن وحدَه (قرارُ المالك) — وما بعده من إعداد الخادم */
export const COUNTRY = 'JO';
