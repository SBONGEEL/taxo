package ly.tajora.rider;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * <b>بابُ «افتح التطبيق» للملفّات المنقولة</b> — لا شاشةَ فيه، كأخيه في وحدة الكابتن.
 *
 * <p>الملفّاتُ الأصليّة (الإشعارات، رنينُ المكالمة، الودجات، الفقاعة) تفتح {@code MainActivity} باسمه ومعه «فعلٌ»، وتُبنى هنا
 * <b>كما هي</b> — فيبقى الاسمُ، وهذا البابُ يسلّم النيّةَ بما تحمله إلى نشاط React Native ثمّ ينتهي.
 */
public class MainActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // نشاطُ React Native بفعله (`tools/with-app-id.js`) — وقد يكون هذا البابُ نفسُه نشاطَ البداية، فلا يُسأل عنه أوّلاً
        Intent launch = new Intent("ly.tajora.action.OPEN").setPackage(getPackageName());
        if (launch.resolveActivity(getPackageManager()) == null) launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launch != null) {
            Intent from = getIntent();
            if (from != null) {
                if (from.getExtras() != null) launch.putExtras(from.getExtras());
                if (from.getData() != null) launch.setData(from.getData());
            }
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(launch);
        }
        finish();
    }
}
