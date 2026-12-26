// **ما لا يفعله إلا الجهاز نفسُه**: اتّجاهُ الشاشة، والرنين، والطابعة، والشاشةُ الثانية. فوق الوحدة المحلّيّة `modules/taxo-cashier`.
// وكلُّ نداءٍ بلا الوحدة صامت — إلا الطباعة: **لا تقول «طُبع» ولم يُطبع**.
import { requireOptionalNativeModule } from 'expo';
import { Image } from 'react-native';

export type Paper =
  /** ورقةُ المطبخ: رقمٌ كبيرٌ وأصنافٌ وملاحظة، بلا أسعار أصناف */
  | { kind: 'kitchen'; time: string; number: string; lines: PaperLine[]; note: string | null; due: { title: string; money: string; foot: string } | null }
  /** ورقةُ الكيس: للزبون */
  | { kind: 'bag'; store: string; date: string; number: string; lines: PaperLine[]; sums: [string, string][]; total: [string, string]; paid: string; customer: string; foot: string }
  | { kind: 'cancel'; time: string; number: string; reason: string };

export interface PaperLine {
  qty: number;
  name: string;
  options: string;
  money: string;
}

export type Printed = 'done' | 'no_printer' | 'no_paper' | 'failed';
export interface Printer {
  name: string;
  /** أذن الجهازُ باستعمالها */
  allowed: boolean;
}

/** الشاشةُ التي يراها من ينتظر: رقمٌ بلا اسمٍ ولا مبلغ */
export type Second = { kind: 'idle'; store: string } | { kind: 'ready'; ready: string[]; preparing: string[] };

interface TaxoCashier {
  orientation(landscape: boolean): void;
  stayOn(on: boolean): void;
  ring(source: string, loud: boolean): number;
  stopRing(handle: number): void;
  printer(): Printer | null;
  askPrinter(): Promise<boolean>;
  print(papers: string): Promise<Printed>;
  preview(paper: string): Promise<string>;
  second(content: string | null): boolean;
}

const native = requireOptionalNativeModule<TaxoCashier>('TaxoCashier');

function quiet<T>(run: () => T, or: T): T {
  try {
    return run();
  } catch {
    return or;
  }
}

export const orientation = (landscape: boolean) => quiet(() => native?.orientation(landscape), undefined);
export const stayOn = (on: boolean) => quiet(() => native?.stayOn(on), undefined);

export function ring(asset: number, loud: boolean): () => void {
  const source = quiet(() => Image.resolveAssetSource(asset)?.uri ?? null, null);
  const handle = source === null ? 0 : quiet(() => native?.ring(source, loud) ?? 0, 0);
  return () => quiet(() => native?.stopRing(handle), undefined);
}

/** `null` = لا طابعةَ موصولة */
export const printer = () => quiet(() => native?.printer() ?? null, null);
export const askPrinter = () => native?.askPrinter().catch(() => false) ?? Promise.resolve(false);
export const print = (papers: Paper[]): Promise<Printed> => native?.print(JSON.stringify(papers)).catch(() => 'failed' as const) ?? Promise.resolve('no_printer');
/** صورةُ الورقة كما تخرج من الطابعة — عنوانُ ملفٍّ على الجهاز */
export const preview = (paper: Paper): Promise<string | null> => native?.preview(JSON.stringify(paper)).catch(() => null) ?? Promise.resolve(null);
/** `false` = لا شاشةَ ثانيةً في هذا الجهاز */
export const second = (content: Second | null) => quiet(() => native?.second(content === null ? null : JSON.stringify(content)) ?? false, false);
