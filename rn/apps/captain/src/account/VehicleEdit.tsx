// **تعديلُ بيانات المركبة** — نموذجُ `screens/Vehicle.tsx → VehicleForm` الحاليّ بنصوصه وبابه، وبمنتقيات التسجيل نفسِها فلا يصير
// للمركبة اسمان. **وتغييرُ ما تشهد عليه رخصتُها يعيد الحساب «قيد المراجعة»** — يُقال قبل الحفظ، والجوابُ يقول ما وقع.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Button, Field, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { updateVehicle } from '@/api/endpoints';
import type { Vehicle } from '@/api/types';
import { useConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { rulesFor } from '@/lib/validation';
import { useVehicleCatalog } from '@/lib/vehicle-catalog';
import { VEHICLE_COLORS, vehicleYears } from '@/lib/vehicle-options';

import { ColorField, MakeField, ModelField, YearField } from '../auth/VehiclePickers';
import { useAppState } from '../state';

interface Props {
  vehicle: Vehicle;
  /** حسابُه معتمَد — وحدَه من يخسر اعتمادَه بالتغيير */
  approved: boolean;
  onCancel: () => void;
  onSaved: (reverted: boolean) => void;
}

export function VehicleEdit({ vehicle, approved, onCancel, onSaved }: Props) {
  const ui = useUi();
  const app = useAppState();
  const { config } = useConfig();
  const catalog = useVehicleCatalog(app.user?.country_code);
  const [make, setMake] = useState(vehicle.make);
  const [model, setModel] = useState(vehicle.model);
  const [year, setYear] = useState(String(vehicle.year));
  const [color, setColor] = useState(vehicle.color);
  const [plate, setPlate] = useState(vehicle.plate_number);
  const [error, setError] = useState<string | null>(null);
  const rule = rulesFor(config?.validation, 'vehicle_create').year;
  const years = vehicleYears(typeof rule?.min === 'number' ? rule.min : 1990, typeof rule?.max === 'number' ? rule.max : 2100);
  const identity = make !== vehicle.make || model !== vehicle.model || year !== String(vehicle.year) || plate.trim() !== vehicle.plate_number;
  const ready = make.trim() !== '' && model.trim() !== '' && color.trim() !== '' && plate.trim() !== '' && Number(year) > 0;

  const save = async () => {
    setError(null);
    try {
      const result = await updateVehicle(vehicle.id, { make: make.trim(), model: model.trim(), year: Number(year), color: color.trim(), plate_number: plate.trim() });
      onSaved(result.approval_reverted);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الحفظ'));
    }
  };

  return (
    <View style={styles.root} testID="vehicle-form">
      <MakeField
        makes={catalog.rows}
        value={make}
        onChange={(next) => {
          // ماركةٌ غيرُها ⇐ الموديلُ يُختار من جديد
          if (next !== make) setModel('');
          setMake(next);
        }}
      />
      <ModelField makes={catalog.rows} make={make} value={model} onChange={setModel} />
      <YearField years={years} value={year} onChange={setYear} />
      <ColorField options={VEHICLE_COLORS} value={color} error={null} onChange={setColor} />
      <Field testID="vehicle-form-plate" label={tr('رقم اللوحة')} value={plate} autoCorrect={false} autoCapitalize="characters" onChangeText={setPlate} />
      {identity && approved ? (
        <Txt color={ui.c.warning} testID="vehicle-form-warning">
          {tr('هذه بياناتٌ في رخصة المركبة — حفظُها يعيد حسابك «قيد المراجعة» حتى يعتمدها المشرف، ولا تصلك طلباتٌ حتى ذلك.')}
        </Txt>
      ) : null}
      {error ? (
        <Txt color={ui.c.danger} testID="vehicle-form-error">
          {error}
        </Txt>
      ) : null}
      <Button testID="vehicle-form-save" label={tr('حفظ')} kind="primary" size="md" disabled={!ready} onPress={save} />
      <Button testID="vehicle-form-cancel" label={tr('إلغاء')} kind="ghost" size="md" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { gap: space.lg } });
