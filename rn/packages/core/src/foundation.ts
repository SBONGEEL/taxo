// **قياسُ الأساس** — ما تعرضه شاشةُ بيان البناء ليُقرأ من الهاتف أن المنقولَ يعمل فعلاً، لا أنه حُزم وحسب:
//
//   · اللغةُ التي حسمها `lib/i18n` المنقول، وتبديلُها (يُحفظ ويُعاد التشغيل كما في التطبيق الحاليّ).
//   · الخادمُ الذي خُبز عنوانُه، وجوابُ `/config` عبر عميل الخادم المنقول — **بلغة التطبيق** (أسماءُ الدول يكتبها الخادم).
//   · مفاتيحُ لوحة الإدارة كما وصلت لكلِّ دولة (كم مفعَّلاً من كم).
//   · الجلسة: دخولٌ بحساب تجربة، ثمّ `GET /auth/me`، وأين يسكن رمزُ التجديد (المخزنُ الآمن لا التخزينُ العاديّ) — وبقاؤها بعد الإغلاق.
//   · أن `localStorage` يحفظ بين تشغيلَين (عدّادُ الفتح).
//
// **ليست شاشةً من التصميم** — تُزال حين تُبنى الشاشاتُ المعتمدة. ولا شيءَ هنا يستورد المنقولَ: كلُّ تطبيقٍ يحقن دوالَّه (`probe`).

import { useCallback, useEffect, useRef, useState } from 'react';

import { legacyMigrationReport } from './legacy-migration';
import { refreshIsHeldSecurely } from './secure-refresh';

const BOOT_KEY = 'taxo.rn.boot_count';
/** اسمُه في عميل الخادم المنقول — يُقرأ هنا **للقياس وحدَه**: يجب أن يبقى فارغاً على الهاتف. */
const PLAIN_REFRESH_KEY = 'taxo.refresh_token';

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

export type FoundationLanguage = 'ar' | 'fr';

export interface FoundationUser {
  name: string;
  role: string;
  country_code: string;
}

export interface FoundationConfig {
  app: string;
  countries: readonly { country_code: string; name: string; features: Readonly<Record<string, boolean>> }[];
}

export interface FoundationTokenPair {
  access_token: string;
  refresh_token: string;
}

/** ما يحقنه كلُّ تطبيقٍ من منقوله (`@/api/client` و`@/api/endpoints` و`@/lib/i18n`). */
export interface FoundationProbe {
  language: FoundationLanguage;
  apiUrl: string;
  getConfig: () => Promise<FoundationConfig>;
  setLanguage: (next: FoundationLanguage) => void;
  /** يملأ الذاكرةَ من المخزن الآمن — قبل أن يُحكم بخروج أحد */
  hydrate: () => Promise<void>;
  hasTokens: () => boolean;
  getMe: () => Promise<FoundationUser>;
  login: (
    phone: string,
    password: string,
    country: string,
  ) => Promise<{ totp_required: boolean; user: FoundationUser | null; tokens: FoundationTokenPair | null }>;
  saveTokens: (pair: FoundationTokenPair) => void;
  /** إبطالُ الجلسة على الخادم ثمّ محوُ الرموز من الهاتف */
  logout: () => Promise<void>;
}

export type SessionPhase = 'checking' | 'out' | 'in';

export interface Foundation {
  lines: string[];
  language: FoundationLanguage;
  session: SessionPhase;
  busy: boolean;
  signIn: (phone: string, password: string, country: string) => void;
  signOut: () => void;
  switchLanguage: () => void;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useFoundation(probe: FoundationProbe): Foundation {
  const fr = probe.language === 'fr';
  const pick = useCallback((ar: string, french: string) => (fr ? french : ar), [fr]);

  const [server, setServer] = useState(pick('الخادم: يُسأل…', 'Serveur : en cours…'));
  const [flags, setFlags] = useState<string | null>(null);
  const [session, setSession] = useState<SessionPhase>('checking');
  const [sessionLine, setSessionLine] = useState(pick('الجلسة: تُقرأ…', 'Session : lecture…'));
  const [vault, setVault] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);

  const measureVault = useCallback(async () => {
    const secure = await refreshIsHeldSecurely();
    let plain = false;
    try {
      plain = localStorage.getItem(PLAIN_REFRESH_KEY) !== null;
    } catch {
      // بلا تخزين
    }
    if (!alive.current) return;
    const yes = pick('نعم', 'oui');
    const no = pick('لا', 'non');
    setVault(
      pick(
        `رمز التجديد: في المخزن الآمن ${secure ? yes : no} · في التخزين العاديّ ${plain ? yes : no}`,
        `Jeton de renouvellement : coffre sécurisé ${secure ? yes : no} · stockage simple ${plain ? yes : no}`,
      ),
    );
  }, [pick]);

  const showUser = useCallback(
    (user: FoundationUser, how: string) => {
      setSession('in');
      setSessionLine(
        pick(
          `الجلسة: داخل — ${user.name} (${user.role} · ${user.country_code}) · ${how}`,
          `Session : connecté — ${user.name} (${user.role} · ${user.country_code}) · ${how}`,
        ),
      );
    },
    [pick],
  );

  useEffect(() => {
    alive.current = true;

    probe
      .getConfig()
      .then((config) => {
        if (!alive.current) return;
        const names = config.countries.map((country) => country.name).join(fr ? ', ' : '، ');
        setServer(
          pick(
            `الخادم: أجاب (${config.app} · ${config.countries.length} دولة: ${names})`,
            `Serveur : a répondu (${config.app} · ${config.countries.length} pays : ${names})`,
          ),
        );
        const counts = config.countries
          .map((country) => {
            const values = Object.values(country.features);
            return `${country.country_code} ${values.filter(Boolean).length}/${values.length}`;
          })
          .join(' · ');
        setFlags(pick(`مفاتيح الإدارة (مفعّل/الكلّ): ${counts}`, `Réglages admin (actifs/total) : ${counts}`));
      })
      .catch((error: unknown) => {
        if (alive.current) setServer(pick(`الخادم: لم يُجب — ${describe(error)}`, `Serveur : pas de réponse — ${describe(error)}`));
      });

    // **الجلسةُ عند الفتح**: المخزنُ الآمن أوّلاً، ثمّ يُسأل الخادم — فمن دخل ثمّ أغلق التطبيقَ يجده داخلاً
    probe
      .hydrate()
      .then(async () => {
        if (!probe.hasTokens()) {
          if (alive.current) {
            setSession('out');
            setSessionLine(pick('الجلسة: خارج', 'Session : déconnecté'));
          }
          return;
        }
        const me = await probe.getMe();
        if (alive.current) showUser(me, pick('بقيت بعد الإغلاق', 'conservée après fermeture'));
      })
      .catch((error: unknown) => {
        if (!alive.current) return;
        setSession('out');
        setSessionLine(pick(`الجلسة: خارج — ${describe(error)}`, `Session : déconnecté — ${describe(error)}`));
      })
      .finally(() => {
        void measureVault();
      });

    return () => {
      alive.current = false;
    };
    // مرّةً عند الفتح — `probe` ثابتٌ في كلِّ تطبيق
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signIn = useCallback(
    (phone: string, password: string, country: string) => {
      if (busy) return;
      setBusy(true);
      setSessionLine(pick('الجلسة: يدخل…', 'Session : connexion…'));
      probe
        .login(phone.trim(), password, country)
        .then(async (answer) => {
          if (answer.totp_required || !answer.tokens) {
            // حسابٌ بعاملٍ ثانٍ — ليس من حسابات التجربة؛ لا يُكمَل هنا
            if (alive.current) {
              setSessionLine(
                pick('الجلسة: يطلب الخادم رمزاً ثانياً — لا يُكمَل من هذه الشاشة', 'Session : second facteur demandé'),
              );
            }
            return;
          }
          probe.saveTokens(answer.tokens);
          const me = await probe.getMe();
          if (alive.current) showUser(me, pick('دخل الآن', 'connexion réussie'));
        })
        .catch((error: unknown) => {
          if (!alive.current) return;
          setSession('out');
          setSessionLine(pick(`الجلسة: رُفض الدخول — ${describe(error)}`, `Session : refusée — ${describe(error)}`));
        })
        .finally(() => {
          if (alive.current) setBusy(false);
          // الحفظُ في المخزن الآمن بلا انتظار — يُقاس بعد لحظة
          setTimeout(() => void measureVault(), 600);
        });
    },
    [busy, measureVault, pick, probe, showUser],
  );

  const signOut = useCallback(() => {
    if (busy) return;
    setBusy(true);
    probe
      .logout()
      .catch(() => undefined)
      .finally(() => {
        if (!alive.current) return;
        setBusy(false);
        setSession('out');
        setSessionLine(pick('الجلسة: خارج', 'Session : déconnecté'));
        setTimeout(() => void measureVault(), 600);
      });
  }, [busy, measureVault, pick, probe]);

  const switchLanguage = useCallback(() => {
    probe.setLanguage(fr ? 'ar' : 'fr');
  }, [fr, probe]);

  let host = probe.apiUrl;
  try {
    host = new URL(probe.apiUrl).host;
  } catch {
    // يُعرض كما هو
  }

  // **ما نُقل من التطبيق الحاليّ** عند أوّل فتحٍ بعد الترقية (`legacy-migration.ts`) — يُقرأ من الهاتف في تجربة الترقية
  const moved = legacyMigrationReport();
  const movedLine = !moved
    ? pick('النقل من التطبيق الحاليّ: لم يُحسم بعد', 'Reprise de l’ancienne app : en attente')
    : !moved.found
      ? pick('النقل من التطبيق الحاليّ: لا شيءَ على هذا الهاتف', 'Reprise de l’ancienne app : rien sur ce téléphone')
      : pick(
          `النقل من التطبيق الحاليّ: ${moved.settingsRead ? `${moved.keys} إعداداً` : 'الإعداداتُ لم تُقرأ'} · رمز الدخول ${moved.refresh ? 'نُقل' : 'لم يُنقل'}`,
          `Reprise de l’ancienne app : ${moved.settingsRead ? `${moved.keys} réglages` : 'réglages non lus'} · session ${moved.refresh ? 'reprise' : 'non reprise'}`,
        );

  const lines = [
    movedLine,
    pick(`اللغة: العربيّة (${probe.language})`, `Langue : français (${probe.language})`),
    pick(`العنوان: ${host}`, `Adresse : ${host}`),
    server,
    ...(flags ? [flags] : []),
    sessionLine,
    ...(vault ? [vault] : []),
    pick(`مرّاتُ الفتح: ${bootCount || 'التخزينُ لا يعمل'}`, `Ouvertures : ${bootCount || 'stockage en panne'}`),
  ];

  return { lines, language: probe.language, session, busy, signIn, signOut, switchLanguage };
}
