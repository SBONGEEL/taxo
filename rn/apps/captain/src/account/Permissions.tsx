// **«جاهزية التطبيق»** (`/account/permissions`) بمنطق `screens/Permissions.tsx` ونصوصِها حرفاً — **شاشةُ أذوناتٍ حالٌ لا معالج**:
// 1. **حالُ المنصّة حيّة**: تُقرأ من النظام في كلِّ فتحةٍ وعند العودة من إعدادات الهاتف، ولا تُحفظ إجابةٌ قديمة.
// 2. **والطلبُ في سياقه**: كلُّ صفٍّ يقول ما ينكسر بغيابه بعينه (`lib/permission-rows` — منسوخٌ بايتاً ببايت).
// 3. **ومانعٌ يفترق عن ناصح**: المانعُ أحمرُ في الأعلى، والناصحُ تنبيه.
// ولا يُدَّعى أنّ إعدادات المصنّع ضُبطت (`manufacturerSettingsKnown` دائماً `false`).
//
// **هذه الحزمةُ كغلافٍ بلا ملحق `Permissions`** (لم يُبنَ مقابلُه هنا بعد): «تفعيل» يفتح تفاصيلَ التطبيق أو صفحةَ الإذن عبر `OfferAlert` كما في
// الغلاف الأقدم، وصفُّ «الموقع في الهاتف» وصفحةُ التشغيل التلقائيّ لا يظهران حتى يُبنى. وصانعُ الهاتف من ثوابت المنصّة.

import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Chip, IconButton, LineIcon, OrangeHeader, Sheet, Skeleton, Txt, useUi, type LineName } from '@taxo/ui';

import { BRAND_LABEL, BRAND_STEPS, brandOf, type BrandKey } from '@/lib/brand-battery';
import { useFeature } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { alertsAvailable, permissionStatus, type PermissionStatus } from '@/lib/offer-alert';
import { enableLocationServices, enablePermission, hintFor, type Hint } from '@/lib/permission-enable';
import { REPORT_KEY, ROWS } from '@/lib/permission-rows';
import {
  PERMISSION_META,
  centerAvailable,
  openPermission,
  readBrand,
  readLocationSignals,
  readPermissions,
  type OpenedAt,
  type PermissionKey,
  type PermissionState,
} from '@/lib/permissions-center';

/** أيقونةُ كلِّ إذن بمعناه — بالمفتاح لا بالترتيب. */
const ROW_ICON: Record<string, LineName> = {
  location: 'pin',
  notifications: 'bell',
  offerChannel: 'bell',
  backgroundLocation: 'locate',
  batteryUnrestricted: 'power',
  overlay: 'grid',
  fullScreenIntent: 'chevrons',
};

type Tone = 'ok' | 'danger' | 'warn';

export function Permissions({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [state, setState] = useState<PermissionStatus | null>(null);
  // **صانعُ الهاتف** — ومنه خطواتُ البطارية، ويختار صاحبُه غيرَه إن أخطأ الجسر
  const [brand, setBrand] = useState<BrandKey>('other');
  const [brandRaw, setBrandRaw] = useState('');
  useEffect(() => {
    void readBrand().then((raw) => {
      const fromPlatform = (Platform.constants as { Manufacturer?: unknown }).Manufacturer;
      const known = raw || (typeof fromPlatform === 'string' ? fromPlatform : '');
      setBrandRaw(known);
      setBrand(brandOf(known));
    });
  }, []);
  // **زرُّ الموقع في الهاتف** (GPS) — ليس إذناً، فصفُّه يظهر حين يُعرف أنه مطفأ وحدَه
  const [gps, setGps] = useState<PermissionState>('unknown');
  const [pending, setPending] = useState<{ hint: Hint; key: PermissionKey } | null>(null);
  const [checked, setChecked] = useState(false);

  const read = useCallback(async () => {
    setState(await permissionStatus());
    setGps((await readLocationSignals()).services);
    setChecked(true);
  }, []);

  useEffect(() => {
    void read();
    // **تُقرأ ثانيةً عند العودة من إعدادات النظام**: المستخدمُ يمنح الإذنَ هناك ولا يمرّ بنا
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void read();
    });
    return () => sub.remove();
  }, [read]);

  // **التشغيلُ التلقائيُّ في صفحة المصنّع** — خلف `permissions_center`، ولا يظهر إلا حيث يعرف الملحقُ صفحةَ مصنّعه. ولا يُدّعى ضبطُه.
  const { profile } = useDriver();
  const centerOn = useFeature(profile?.user.country_code, 'permissions_center');
  const [autostart, setAutostart] = useState(false);
  const [openedAt, setOpenedAt] = useState<OpenedAt | null>(null);
  useEffect(() => {
    if (!centerOn) return;
    void readPermissions().then((rows) => setAutostart(rows.some((row) => row.key === 'autostart')));
  }, [centerOn]);

  /** **«تفعيل»**: تلميحٌ مرئيٌّ إن احتاجت صفحةُ النظام اختياراً، ثمّ حوارُ النظام أو الصفحةُ بعينها؛ والغلافُ الأقدمُ كما كان. */
  async function activate(rowKey: string, fallback?: () => Promise<void>) {
    const key = REPORT_KEY[rowKey];
    if (!key || !centerAvailable()) {
      await fallback?.();
      return;
    }
    const hint = hintFor(key, brandRaw);
    if (hint) {
      setPending({ hint, key });
      return;
    }
    await enablePermission(key);
    void read();
  }

  function go() {
    const target = pending;
    setPending(null);
    if (!target) return;
    if (target.key === 'autostart') void openPermission('autostart').then(setOpenedAt);
    else void enablePermission(target.key).then(() => read());
  }

  const missing = state ? ROWS.filter((row) => !row.read(state) && row.severity === 'blocking') : [];
  const done = state ? ROWS.filter((row) => row.read(state)).length + (gps === 'on' ? 1 : 0) : 0;
  const total = ROWS.length + (gps === 'unknown' ? 0 : 1);
  const ready = total > 0 && done >= total;
  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-permissions">
      <OrangeHeader testID="permissions-header">
        <View style={styles.head}>
          <IconButton testID="permissions-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="permissions-title">
            {tr('جاهزية التطبيق')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!alertsAvailable() ? (
          <Callout testID="permissions-web" tone="plain" body={tr('هذه الشاشة تقرأ أذونات الهاتف، وأنت تفتح التطبيق من المتصفّح — فلا شيء هنا يُقرأ. افتحها من تطبيق الكابتن المثبَّت.')} />
        ) : null}

        {alertsAvailable() && !checked ? <Skeleton height={120} round={radius.card} /> : null}

        {alertsAvailable() && checked && state === null ? (
          <Callout
            testID="permissions-unread"
            tone="warn"
            body={tr('تعذّرت قراءة حال الأذونات من النظام. لا يعني ذلك أنّها ممنوحة ولا أنّها ممنوعة — أعد فتح الشاشة، وإن تكرّر فافتح إعدادات التطبيق.')}
          />
        ) : null}

        {state ? (
          <>
            <View style={card} accessibilityLabel={tr('جاهزية التطبيق')} testID="permissions-ready">
              <View style={styles.line}>
                <LineIcon name={ready ? 'check' : 'lock'} size={20} color={ready ? ui.c.success : ui.c.text} />
                <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                  {tr('جاهزية التطبيق')}
                </Txt>
                <Txt v="label" color={ui.c.text} style={styles.num} testID="permissions-ready-count">
                  {`${done}/${total}`}
                </Txt>
              </View>
              <View style={[styles.track, { backgroundColor: ui.c.sunken }]}>
                <View style={[styles.fill, { backgroundColor: ready ? ui.c.success : ui.c.accent, width: `${total > 0 ? Math.round((done / total) * 100) : 0}%` }]} />
              </View>
            </View>

            {gps === 'off' ? (
              <RowCard
                testID="permissions-gps"
                icon="pin"
                tone="danger"
                label={tr('الموقع في الهاتف مطفأ')}
                chip={tr('مطلوب')}
                why={tr('زرّ الموقع (GPS) في الهاتف مطفأ، فلا يُعرف مكانك ولو مُنح الإذن.')}
                action={tr('تفعيل')}
                onAction={() => void enableLocationServices().then(() => read())}
              />
            ) : null}

            {/* **المانعُ في الأعلى ومنفصل** — ورتبةٌ واحدةٌ للكلِّ تجعل الحرجَ يُقرأ اقتراحاً */}
            {missing.length > 0 ? (
              <Callout
                testID="permissions-blocked"
                tone="danger"
                title={missing.some((row) => row.key === 'location') ? tr('لا تصلك طلبات الآن') : ui.pick('لا تصلك الطلبات وأنت خارج التطبيق', 'Hors de l’application, vous ne recevez pas de demandes')}
                body={`${missing.map((row) => row.label).join(' · ')} ${tr('— امنح ما ينقص أدناه ثم عد.')}`}
              />
            ) : (
              <Callout testID="permissions-ok" tone="ok" title={tr('كل ما يلزم ممنوح')} body={tr('لا شيء يمنع وصول الطلبات إليك من جهة الأذونات.')} />
            )}

            {ROWS.map((row) => {
              const on = row.read(state);
              const tone: Tone = on ? 'ok' : row.severity === 'blocking' ? 'danger' : 'warn';
              return (
                <RowCard
                  key={row.key}
                  testID={`permissions-${row.key}`}
                  icon={ROW_ICON[row.key] ?? 'lock'}
                  tone={tone}
                  label={row.label}
                  chip={on ? tr('ممنوح') : row.severity === 'blocking' ? tr('مطلوب') : tr('مستحسن')}
                  why={row.why}
                  action={!on && row.open ? tr('تفعيل') : undefined}
                  onAction={() => void activate(row.key, row.open)}
                />
              );
            })}

            {/* **ما لا نعرفه يُقال «لا نعرف»** — ولا يُدَّعى ضبطُه */}
            {centerOn && autostart ? (
              <RowCard
                testID="permissions-autostart"
                icon="power"
                tone="warn"
                label={tr(PERMISSION_META.autostart.label)}
                chip={tr('تحقّق منه')}
                why={tr(PERMISSION_META.autostart.why.driver)}
                action={tr('افتح صفحة التشغيل التلقائي')}
                onAction={() => {
                  const hint = hintFor('autostart', brandRaw);
                  if (hint) setPending({ hint, key: 'autostart' });
                  else void openPermission('autostart').then(setOpenedAt);
                }}
                steps={openedAt === 'details' || openedAt === 'none' ? PERMISSION_META.autostart.steps.map((step) => tr(step)) : undefined}
              />
            ) : null}

            <View style={card} testID="permissions-maker">
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('حتى لا تصير «غير متّصل» والتطبيق في الخلفية — خطوات البطارية لهاتفك:')}
              </Txt>
              <View style={styles.brands} accessibilityLabel={tr('نوع الهاتف')}>
                {(Object.keys(BRAND_LABEL) as BrandKey[]).map((key) => (
                  <Chip key={key} testID={`permissions-brand-${key}`} label={tr(BRAND_LABEL[key])} selected={brand === key} onPress={() => setBrand(key)} />
                ))}
              </View>
              <Steps items={BRAND_STEPS[brand].map((step) => tr(step))} />
            </View>

            {!state.manufacturerSettingsKnown ? (
              <View style={styles.fine} testID="permissions-unknown">
                <LineIcon name="help" size={16} color={ui.c.muted} />
                <Txt v="caption" color={ui.c.muted} style={styles.grow}>
                  {tr('وإعدادات المصنّع لا يقرؤها التطبيق ولا يعرف حالها: «التشغيل التلقائيّ» و«توفير الطاقة الخاص» في هواتف سامسونغ وشاومي وهواوي تُوقف الخدمة بلا أن يظهر لنا شيء. فإن انقطع عملك ولا شيء هنا أحمر، فابحث عنها في إعدادات هاتفك.')}
                </Txt>
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <HintSheet hint={pending?.hint ?? null} onGo={go} onClose={() => setPending(null)} />
    </View>
  );
}

function Callout({ testID, tone, title, body }: { testID: string; tone: Tone | 'plain'; title?: string; body: string }) {
  const ui = useUi();
  const soft = tone === 'danger' ? ui.c.dangerSoft : tone === 'warn' ? ui.c.warningSoft : tone === 'ok' ? ui.c.successSoft : ui.c.sunken;
  const ink = tone === 'danger' ? ui.c.danger : tone === 'warn' ? ui.c.warning : tone === 'ok' ? ui.c.success : ui.c.muted;
  return (
    <View style={[styles.callout, { backgroundColor: soft }]} accessibilityRole={tone === 'danger' ? 'alert' : undefined} testID={testID}>
      <LineIcon name={tone === 'ok' ? 'check' : tone === 'plain' ? 'help' : 'alert'} size={20} color={ink} />
      <View style={styles.grow}>
        {title ? (
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {title}
          </Txt>
        ) : null}
        <Txt v="label" color={ui.c.text}>
          {body}
        </Txt>
      </View>
    </View>
  );
}

function Steps({ items }: { items: readonly string[] }) {
  const ui = useUi();
  return (
    <View style={styles.steps}>
      {items.map((item, index) => (
        <View key={item} style={styles.step}>
          <Txt v="caption" color={ui.c.muted} style={styles.num}>
            {`${index + 1}.`}
          </Txt>
          <Txt v="caption" color={ui.c.muted} style={styles.grow}>
            {item}
          </Txt>
        </View>
      ))}
    </View>
  );
}

function RowCard({
  testID,
  icon,
  tone,
  label,
  chip,
  why,
  action,
  onAction,
  steps,
}: {
  testID: string;
  icon: LineName;
  tone: Tone;
  label: string;
  chip: string;
  why: string;
  action?: string;
  onAction: () => void;
  steps?: readonly string[];
}) {
  const ui = useUi();
  const soft = tone === 'danger' ? ui.c.dangerSoft : tone === 'warn' ? ui.c.warningSoft : ui.c.successSoft;
  const ink = tone === 'danger' ? ui.c.danger : tone === 'warn' ? ui.c.warning : ui.c.success;
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: tone === 'danger' ? ui.c.danger : ui.c.line }]} testID={testID}>
      <View style={styles.line}>
        <View style={[styles.tile, { backgroundColor: soft }]}>
          <LineIcon name={icon} size={18} color={ink} />
        </View>
        <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
          {label}
        </Txt>
        <View style={[styles.chip, { backgroundColor: soft }]} testID={`${testID}-state`}>
          <Txt v="caption" color={ink} style={styles.strong}>
            {chip}
          </Txt>
        </View>
      </View>
      <Txt v="caption" color={ui.c.muted}>
        {why}
      </Txt>
      {action ? <Button testID={`${testID}-open`} label={action} kind="soft" size="md" onPress={onAction} /> : null}
      {steps ? <Steps items={steps} /> : null}
    </View>
  );
}

/** **التلميحُ المرئيُّ قبل صفحة النظام** — رسمٌ صغيرٌ لما سيظهر (قائمةُ خيارات، أو مفتاح، أو حوارٌ بزرّين) والمطلوبُ لمسُه مميَّز، ثمّ «متابعة». */
function HintSheet({ hint, onGo, onClose }: { hint: Hint | null; onGo: () => void; onClose: () => void }) {
  const ui = useUi();
  return (
    <Sheet open={hint !== null} onClose={onClose} title={hint ? tr(hint.title) : ''} testID="permissions-hint">
      {hint ? (
        <View style={styles.hint}>
          <View style={[styles.mock, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]} accessible={false} importantForAccessibility="no-hide-descendants">
            <Txt v="caption" color={ui.c.muted} style={styles.num}>
              TAXO
            </Txt>
            {hint.kind === 'dialog' ? (
              <View style={styles.line}>
                {hint.items.map((item, index) => (
                  <View key={item} style={[styles.mockBtn, { backgroundColor: index === hint.pick ? ui.c.accent : ui.c.surface, borderColor: ui.c.line }]}>
                    <Txt v="label" color={index === hint.pick ? ui.c.onAccent : ui.c.text} center style={styles.strong}>
                      {tr(item)}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : (
              hint.items.map((item, index) => {
                const picked = hint.kind === 'toggle' || index === hint.pick;
                return (
                  <View key={item} style={[styles.mockRow, { backgroundColor: ui.c.surface, borderColor: picked ? ui.c.accent : ui.c.line }]}>
                    <View style={[hint.kind === 'toggle' ? styles.mockSwitch : styles.mockRadio, { borderColor: picked ? ui.c.accent : ui.c.muted, backgroundColor: picked ? ui.c.accent : 'transparent' }]} />
                    <Txt v="label" color={ui.c.text} style={[styles.grow, picked ? styles.strong : null]}>
                      {tr(item)}
                    </Txt>
                  </View>
                );
              })
            )}
          </View>
          {hint.note ? (
            <Txt v="caption" color={ui.c.muted}>
              {tr(hint.note)}
            </Txt>
          ) : null}
          <Button testID="permissions-hint-go" label={tr('متابعة')} onPress={onGo} />
          <Button testID="permissions-hint-later" label={tr('ليس الآن')} kind="ghost" onPress={onClose} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  callout: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  brands: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  steps: { gap: space.md },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  fine: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  hint: { gap: space.lg },
  mock: { borderRadius: radius.field, borderWidth: 1, padding: space.lg, gap: space.md },
  mockRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: 12, borderWidth: 1, padding: space.lg },
  mockRadio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  mockSwitch: { width: 34, height: 18, borderRadius: 9, borderWidth: 2 },
  mockBtn: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: space.lg },
});
