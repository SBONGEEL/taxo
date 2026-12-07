/** **قفلُ التطبيق** (تطبيقُ المشرف ٠٧/١٢، البند ٣) — في «الأمان» لأنه «ما يخصّ جهازي». لا يُرسم في المتصفّح ولا في غلافٍ أقدم. */
import { useEffect, useState } from "react";

import { Segmented } from "@/components/ui/Segmented";
import { lockState, setLock, type LockState } from "@/lib/admin-device";
import { Button } from "@/components/ui/Button";

const MINUTES = [
  { key: "1", label: "دقيقة" },
  { key: "5", label: "5 دقائق" },
  { key: "15", label: "15 دقيقة" },
  { key: "30", label: "30 دقيقة" },
];

export function LockCard() {
  const [state, setState] = useState<LockState | null>(null);
  useEffect(() => {
    void lockState().then(setState);
  }, []);
  if (!state) return null;
  return (
    <section className="mt-24 rounded-16 border border-line bg-surface p-16" data-testid="app-lock">
      <h2 className="text-15 font-bold text-ink">قفلُ التطبيق</h2>
      <p className="mt-4 text-12.5 leading-note text-muted">
        {state.available
          ? "يُفتح بالبصمة أو الوجه أو قفل الهاتف عند كلِّ تشغيل، وبعد الخمول بالمدّة التي تختارها."
          : "لا بصمةَ ولا قفلَ شاشةٍ مُعَدٌّ على هذا الهاتف — أعِدّ أحدَهما من إعدادات الهاتف ليعمل القفل."}
      </p>
      {state.available ? (
        <>
          <Button
            className="mt-12"
            size="sm"
            variant={state.enabled ? "secondary" : "primary"}
            onClick={() => void setLock({ enabled: !state.enabled }).then((next) => next && setState(next))}
          >
            {state.enabled ? "إيقاف القفل" : "تشغيل القفل"}
          </Button>
          {state.enabled ? (
            <div className="mt-12">
              <Segmented
                label="يُقفل بعد خمول"
                value={String(state.minutes)}
                options={MINUTES}
                onPick={(key) => void setLock({ minutes: Number(key) }).then((next) => next && setState(next))}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
