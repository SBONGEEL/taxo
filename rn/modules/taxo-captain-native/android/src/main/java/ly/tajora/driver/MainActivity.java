package ly.tajora.driver;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * <b>بابُ «افتح التطبيق» للملفّات المنقولة</b> — لا شاشةَ فيه.
 *
 * <p>في التطبيق الحاليّ {@code MainActivity} هو نشاطُ الغلاف، والملفّاتُ الأصليّة (الزرُّ العائم، بطاقةُ الطلب، الإشعارات، الودجات)
 * تفتحه باسمه: {@code new Intent(ctx, MainActivity.class)} ومعه «فعلٌ» ({@code taxo_action}). وتلك الملفّاتُ تُبنى هنا <b>كما هي</b>،
 * فيبقى الاسمُ — وهذا البابُ <b>يسلّم النيّةَ بما تحمله إلى نشاط React Native</b> (نشاطُ التشغيل لهذه الحزمة) ثمّ ينتهي.
 *
 * <p>وما كان يفعله نشاطُ الغلاف عند الظهور والاختفاء (طيُّ البطاقة، إظهارُ الزرّ العائم) في {@link ShellLifecycle}.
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
