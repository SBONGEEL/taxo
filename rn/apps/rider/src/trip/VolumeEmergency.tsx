// **«زرّ الصوت للطوارئ»** — الإعدادُ من `components/VolumeEmergencySetting.tsx` والفعلُ من `useVolumeEmergency` الحاليَّين بنصوصهما:
// يشعله الراكبُ بنفسه ويختار جهتَه، ويُسلَّح أثناء الرحلة الجارية وحدَها. عند الثالثة: **الفريقُ أوّلاً**، ثمّ رسالةٌ جاهزةٌ إلى جهته
// يضغط هو «إرسال» فيها. **والجهةُ على هاتفه وحدَه.** (ومن أشعله في التطبيق الحاليّ يبقى مشتعلاً بعد الترقية — الاسمان نفسُهما.)

import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, LineIcon, Toggle, Txt, useUi } from '@taxo/ui';
import { Capacitor, type PluginListenerHandle, registerPlugin } from '@capacitor/core';

import { createTrackLink, pressEmergency } from '@/api/endpoints';
import type { Ride } from '@/api/types';
import { useFeature } from '@/lib/config';
import { trackUrl } from '@/lib/for-other';
import { tr } from '@/lib/i18n';
import { emergencyText, normalizeContact, setVolumeEmergency, volumeEmergencyChosen, volumeEmergencyContact } from '@/lib/volume-emergency';

import { useAppState } from '../state';

const FLAG = 'volume_emergency';
const LIVE: ReadonlySet<string> = new Set(['accepted', 'arrived', 'in_progress', 'at_stop']);

const native = registerPlugin<{
  arm(options: { on: boolean }): Promise<void>;
  addListener(event: 'trigger', handler: () => void): Promise<PluginListenerHandle>;
}>('VolumeTrigger');

export function useVolumeEmergency(ride: Ride | null): void {
  const on = useFeature(useAppState().user?.country_code, FLAG);
  const contact = volumeEmergencyContact();
  const rideId = on && volumeEmergencyChosen() && contact && ride && LIVE.has(ride.status) ? ride.id : null;
  const plate = ride?.driver?.vehicle?.plate_number ?? null;
  useEffect(() => {
    if (!Capacitor.isPluginAvailable('VolumeTrigger')) return undefined;
    void native.arm({ on: rideId !== null }).catch(() => undefined);
    if (rideId === null || !contact) return undefined;
    let handle: PluginListenerHandle | null = null;
    let gone = false;
    let busy = false;
    const fire = async () => {
      // الفريقُ أوّلاً — ولو تعذّر الرابطُ أو الرسالة
      await pressEmergency({ app: 'rider', ride_id: rideId }).catch(() => undefined);
      let live: string | null = null;
      try {
        live = trackUrl((await createTrackLink(rideId)).token);
      } catch {
        live = null;
      }
      await Linking.openURL(`sms:${contact}?body=${encodeURIComponent(emergencyText(live, plate))}`).catch(() => undefined);
    };
    void native
      .addListener('trigger', () => {
        if (busy) return;
        busy = true;
        void fire().finally(() => setTimeout(() => (busy = false), 10_000));
      })
      .then((value) => {
        if (gone) void value.remove();
        else handle = value;
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      void handle?.remove();
      void native.arm({ on: false }).catch(() => undefined);
    };
  }, [rideId, contact, plate]);
}

export function VolumeEmergencySetting() {
  const ui = useUi();
  const on = useFeature(useAppState().user?.country_code, FLAG);
  const [enabled, setEnabled] = useState(volumeEmergencyChosen);
  const [contact, setContact] = useState(() => volumeEmergencyContact() ?? '');
  const [explained, setExplained] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!on || !Capacitor.isPluginAvailable('VolumeTrigger')) return null;
  const save = (next: boolean) => {
    const number = normalizeContact(contact);
    if (next && !number) {
      setError(tr('اكتب رقم الجهة كاملاً بمفتاح الدولة، مثل +962791234567'));
      return;
    }
    setError(null);
    setVolumeEmergency(next, number);
    setEnabled(next);
    if (next) setExplained(false);
  };
  return (
    <View style={[styles.root, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="settings-volume">
      <View style={styles.row}>
        <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
          <LineIcon name="shield" size={20} />
        </View>
        <View style={styles.main}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {tr('زرّ الصوت للطوارئ')}
          </Txt>
          <Txt v="caption" color={ui.c.muted}>
            {tr('اضغط «خفض الصوت» ثلاث مرّات سريعاً أثناء الرحلة والتطبيق مفتوح.')}
          </Txt>
        </View>
        <Toggle testID="settings-volume-toggle" label={tr('زرّ الصوت للطوارئ')} value={enabled} onChange={() => (enabled ? save(false) : setExplained(true))} />
      </View>
      {explained || enabled ? (
        <>
          {!enabled ? (
            <Txt v="label" color={ui.c.muted}>
              {tr(
                'عند الضغطة الثالثة: نُنبّه فريق TAXO فوراً بموقعك وبيانات الرحلة، ونفتح لك رسالةً جاهزةً إلى الجهة التي تختارها فيها رابطُ موقعك المباشر ولوحةُ السيارة — وتضغط أنت «إرسال». رقمُ الجهة يبقى على هاتفك ولا يصلنا.',
              )}
            </Txt>
          ) : null}
          <Field
            testID="settings-volume-contact"
            label={tr('رقم الجهة')}
            value={contact}
            error={error ?? undefined}
            keyboardType="phone-pad"
            placeholder="+962791234567"
            onChangeText={setContact}
            onBlur={() => {
              if (enabled) save(true);
            }}
          />
          {!enabled ? <Button testID="settings-volume-save" label={tr('فعّل')} kind="primary" size="md" onPress={() => save(true)} /> : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl, paddingVertical: space.xl, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  strong: { fontFamily: fonts.bold },
  main: { flex: 1, minWidth: 0 },
});
