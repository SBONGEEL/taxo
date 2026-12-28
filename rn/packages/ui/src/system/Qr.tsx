// **رمزُ QR** — يُرسم على الجهاز من النصّ نفسِه (رابطُ دعوة الكابتن، وطلبُ كليك لاحقاً)، بلا شبكةٍ ولا صورةٍ تُحمَّل.
// **داكنٌ على أبيض دائماً** في الفاتح والداكن: الكاميرا تقرأ التباينَ لا الهويّة، وحولَه هامشٌ هادئٌ بأربع خانات كما يطلب المعيار.

import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { toQR } from 'toqr';

interface QrProps {
  value: string;
  /** ضلعُ المربّع كلِّه بهامشه */
  size: number;
  label: string;
  testID?: string;
}

const QUIET = 4;
const DARK = '#14161a';
const LIGHT = '#ffffff';

/** خاناتُ الرمز وحدَها — لمن يرسمها بغير هذا المكوّن (شهادةُ المؤسِّس) */
export const qrCells = (value: string): boolean[] => Array.from(toQR(value), (cell) => cell === 1);

export function Qr({ value, size, label, testID }: QrProps) {
  const drawn = useMemo(() => {
    try {
      const cells = toQR(value);
      const n = Math.round(Math.sqrt(cells.length));
      let d = '';
      // صفوفٌ من مقاطعَ أفقيّة — مسارٌ واحدٌ لا ألفُ مربّع
      for (let y = 0; y < n; y += 1) {
        let x = 0;
        while (x < n) {
          if (cells[y * n + x]) {
            let run = 1;
            while (x + run < n && cells[y * n + x + run]) run += 1;
            d += `M${x + QUIET} ${y + QUIET}h${run}v1h-${run}z`;
            x += run;
          } else {
            x += 1;
          }
        }
      }
      return { d, side: n + QUIET * 2 };
    } catch {
      return null;
    }
  }, [value]);

  if (drawn === null) return null;
  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size, borderRadius: 12, overflow: 'hidden' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${drawn.side} ${drawn.side}`}>
        <Rect x={0} y={0} width={drawn.side} height={drawn.side} fill={LIGHT} />
        <Path d={drawn.d} fill={DARK} />
      </Svg>
    </View>
  );
}
