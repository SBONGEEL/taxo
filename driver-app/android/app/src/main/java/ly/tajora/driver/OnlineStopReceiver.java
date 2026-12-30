package ly.tajora.driver;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** <b>«إيقاف الاستقبال» في إشعار «أنت متصل»</b> (أمرُ المالك ٢٠٢٦-١٢-٣٠، رابعاً) — يوقف بلا فتح التطبيق، وفي الرحلة بعد انتهائها ({@link BubbleSwitch}). */
public class OnlineStopReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        BubbleSwitch.stop(context);
    }
}
