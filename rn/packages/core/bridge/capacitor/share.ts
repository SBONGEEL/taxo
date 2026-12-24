// **بديلُ `@capacitor/share`** — ورقةُ المشاركة في النظام نفسِه، بواجهة الملحق التي يناديها المنقول
// (`components/ride/useTrackingSheet`: مشاركةُ رابط تتبّع الرحلة). (انظر `bridge/README.md`.)

import { Share as SystemShare } from 'react-native';

export interface ShareOptions {
  title?: string;
  text?: string;
  url?: string;
  dialogTitle?: string;
}

export const Share = {
  /** ورقةُ النظام — النصُّ والرابطُ في رسالةٍ واحدة كما يفعل الملحقُ على أندرويد. **إلغاؤها ليس خطأ.** */
  async share(options: ShareOptions): Promise<{ activityType?: string }> {
    const message = [options.text, options.url].filter(Boolean).join('\n');
    const done = await SystemShare.share({ title: options.title, message }, { dialogTitle: options.dialogTitle });
    return { activityType: done.activityType ?? undefined };
  },
  async canShare(): Promise<{ value: boolean }> {
    return { value: true };
  },
};
