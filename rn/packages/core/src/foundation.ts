// **سطورُ قياس الأساس** — ما تعرضه شاشةُ بيان البناء ليُقرأ من الهاتف أن المنقولَ يعمل فعلاً، لا أنه حُزم وحسب:
// اللغةُ التي حسمها `lib/i18n` المنقول، والخادمُ الذي خُبز عنوانُه، وجوابُ `/config` عبر عميل الخادم المنقول،
// وأن `localStorage` يحفظ بين تشغيلَين (عدّادُ الإقلاع). **ليست شاشةً من التصميم** — تُزال حين تُبنى الشاشاتُ المعتمدة.

import { useEffect, useState } from 'react';

const BOOT_KEY = 'taxo.rn.boot_count';

/** يُحسب مرّةً لكلِّ تشغيل: كم مرّةً أقلع التطبيقُ على هذا الهاتف — دليلُ أن التخزينَ يبقى بعد الإغلاق. */
function bumpBootCount(): number {
  try {
    const next = Number(localStorage.getItem(BOOT_KEY) ?? '0') + 1;
    localStorage.setItem(BOOT_KEY, String(next));
    return next;
  } catch {
    return 0;
  }
}

const bootCount = bumpBootCount();

export interface FoundationProbe {
  language: string;
  apiUrl: string;
  /** نداءُ `/config` عبر العميل المنقول — يعيد اسمَ التطبيق وعددَ الدول كما قالها الخادم */
  getConfig: () => Promise<{ app: string; countries: readonly unknown[] }>;
}

export function useFoundationLines(probe: FoundationProbe): string[] {
  const [server, setServer] = useState('الخادم: يُسأل…');

  useEffect(() => {
    let alive = true;
    probe
      .getConfig()
      .then((config) => {
        if (alive) setServer(`الخادم: أجاب (${config.app} · ${config.countries.length} دولة)`);
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        if (alive) setServer(`الخادم: لم يُجب — ${message}`);
      });
    return () => {
      alive = false;
    };
    // مرّةً عند الفتح — `probe` ثابتٌ في كلِّ تطبيق
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let host = probe.apiUrl;
  try {
    host = new URL(probe.apiUrl).host;
  } catch {
    // يُعرض كما هو
  }

  return [`اللغة: ${probe.language}`, `العنوان: ${host}`, server, `مرّاتُ الفتح: ${bootCount || 'التخزينُ لا يعمل'}`];
}
