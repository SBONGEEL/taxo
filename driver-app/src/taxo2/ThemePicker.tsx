/** **منتقي المظهر** (U7 — لوحةُ Claude Design v43 المعتمدة، «المظهر»): بلاطةُ لوحِ الألوان، والعنوانُ وسطرٌ يقول ما يفعله الخيارُ المختار،
 * ثمّ مقطعٌ من خياراتٍ بأيقوناتها، والمختارُ ورقةٌ مرفوعة. **عرضٌ وحدَه**: الخياراتُ ومعانيها من التطبيق (الراكب: النظام/فاتح/داكن؛
 * الكابتن: فاتح/داكن، و«تلقائي» الليليُّ حيث يشتعل مفتاحُ سوقه) — فلا يتغيّر منطقُ المظهر في أيٍّ منهما.
 * `bare`: داخل مجموعة إعداداتٍ هي بطاقةٌ أصلاً — بلا بطاقةٍ ثانية. */
import { Icon } from "./Icon";
import "./themepicker.css";

export interface ThemeOption<T extends string> {
  value: T;
  label: string;
  icon: string;
  /** ما يُكتب تحت «المظهر» حين يكون هذا المختار */
  caption: string;
}

export function ThemePicker<T extends string>({
  title,
  value,
  options,
  onChange,
  bare = false,
}: {
  title: string;
  value: T;
  options: ReadonlyArray<ThemeOption<T>>;
  onChange: (next: T) => void;
  bare?: boolean;
}) {
  const current = options.find((option) => option.value === value) ?? options[0];
  return (
    <div className={bare ? "t2-theme bare" : "t2-theme"}>
      <div className="t2-theme-head">
        <span className="t2-theme-tile" aria-hidden="true">
          <Icon name="palette" />
        </span>
        <span className="t2-theme-text">
          <span className="t2-theme-title">{title}</span>
          <span className="t2-theme-caption">{current?.caption}</span>
        </span>
      </div>
      <div className="t2-theme-seg" role="radiogroup" aria-label={title}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            className={option.value === value ? "on" : undefined}
            onClick={() => onChange(option.value)}
          >
            <Icon name={option.icon} />
            <span>{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
