package ly.tajora.admin;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.telecom.PhoneAccount;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.List;

/**
 * <b>«افتح بأي واتساب؟» و«الاتصال من أي شريحة؟»</b> (أمرُ المالك ٢٠٢٦-١٢-١٣، المهمّة ٣ — زرّا «واتساب» و«اتصال» في ملفّ المستخدم):
 *
 * <ul>
 *   <li>{@code whatsapps()} — <b>المثبَّتُ وحدَه</b> من واتساب وواتساب للأعمال (بيانُ {@code <queries>} يسمّيهما، فلا يُقرأ غيرُهما من الهاتف).</li>
 *   <li>{@code openWhatsapp({pkg, number})} — يفتح محادثةَ الرقم في النسخة المختارة مباشرةً، <b>ولا يرسل شيئاً</b>: الكتابةُ والإرسالُ بيد الموظّف.</li>
 *   <li>{@code sims()} — شرائحُ الاتصال (اسمُها كما يسمّيها الهاتف) بعد إذن «الهاتف»؛ ومن رفض الإذنَ تُعاد قائمةٌ فارغة فيُفتح المتّصلُ العاديّ.</li>
 *   <li>{@code call({number, sim})} — اتصالٌ من الشريحة المختارة؛ وبلا شريحةٍ أو بلا إذنٍ <b>يُفتح المتّصلُ والرقمُ فيه</b> ولا يُتّصل آليّاً.</li>
 * </ul>
 *
 * <b>والرقمُ أرقامٌ وحدَها</b> (يُنقّى هنا أيضاً)، ولا يُكتب في سجلٍّ ولا يُحفظ — والتذكّرُ (أيُّ نسخةٍ وأيُّ شريحة) في الصفحة لا هنا.
 */
@CapacitorPlugin(
    name = "ContactApps",
    permissions = {
        @Permission(alias = "phone", strings = { Manifest.permission.READ_PHONE_STATE, Manifest.permission.CALL_PHONE })
    }
)
public class ContactAppsPlugin extends Plugin {

    static final String[][] WHATSAPPS = {
        { "com.whatsapp", "واتساب" },
        { "com.whatsapp.w4b", "واتساب للأعمال" },
    };

    static String digits(String raw) {
        return raw == null ? "" : raw.replaceAll("[^0-9]", "");
    }

    static boolean known(String pkg) {
        for (String[] row : WHATSAPPS) if (row[0].equals(pkg)) return true;
        return false;
    }

    static boolean installed(Context context, String pkg) {
        try {
            context.getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    @PluginMethod
    public void whatsapps(PluginCall call) {
        JSArray apps = new JSArray();
        for (String[] row : WHATSAPPS) {
            if (!installed(getContext(), row[0])) continue;
            JSObject app = new JSObject();
            app.put("pkg", row[0]);
            app.put("label", row[1]);
            apps.put(app);
        }
        JSObject answer = new JSObject();
        answer.put("apps", apps);
        call.resolve(answer);
    }

    @PluginMethod
    public void openWhatsapp(PluginCall call) {
        String pkg = call.getString("pkg", "");
        String number = digits(call.getString("number"));
        if (!known(pkg) || number.isEmpty()) {
            call.reject("bad_request");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + number));
        intent.setPackage(pkg);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("not_installed");
        }
    }

    @PluginMethod
    public void sims(PluginCall call) {
        if (getPermissionState("phone") != PermissionState.GRANTED) {
            requestPermissionForAlias("phone", call, "simsAfterPermission");
            return;
        }
        simsNow(call);
    }

    @PermissionCallback
    private void simsAfterPermission(PluginCall call) {
        if (getPermissionState("phone") == PermissionState.GRANTED) {
            simsNow(call);
            return;
        }
        JSObject answer = new JSObject();
        answer.put("sims", new JSArray());
        answer.put("denied", true);
        call.resolve(answer);
    }

    private void simsNow(PluginCall call) {
        JSArray sims = new JSArray();
        try {
            TelecomManager telecom = (TelecomManager) getContext().getSystemService(Context.TELECOM_SERVICE);
            List<PhoneAccountHandle> handles = telecom.getCallCapablePhoneAccounts();
            int index = 1;
            for (PhoneAccountHandle handle : handles) {
                PhoneAccount account = telecom.getPhoneAccount(handle);
                CharSequence label = account != null ? account.getLabel() : null;
                JSObject sim = new JSObject();
                sim.put("id", handle.getId());
                sim.put("label", label != null && label.length() > 0 ? label.toString() : "الشريحة " + index);
                sims.put(sim);
                index++;
            }
        } catch (SecurityException e) {
            // إذنٌ سُحب بين السؤال والقراءة — قائمةٌ فارغة، فيُفتح المتّصلُ العاديّ
        }
        JSObject answer = new JSObject();
        answer.put("sims", sims);
        call.resolve(answer);
    }

    @PluginMethod
    public void call(PluginCall call) {
        String number = digits(call.getString("number"));
        String sim = call.getString("sim");
        if (number.isEmpty()) {
            call.reject("bad_request");
            return;
        }
        Uri uri = Uri.fromParts("tel", "+" + number, null);
        Intent intent;
        if (sim != null && !sim.isEmpty() && getPermissionState("phone") == PermissionState.GRANTED) {
            intent = new Intent(Intent.ACTION_CALL, uri);
            try {
                TelecomManager telecom = (TelecomManager) getContext().getSystemService(Context.TELECOM_SERVICE);
                for (PhoneAccountHandle handle : telecom.getCallCapablePhoneAccounts()) {
                    if (sim.equals(handle.getId())) {
                        intent.putExtra(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, handle);
                        break;
                    }
                }
            } catch (SecurityException e) {
                intent = new Intent(Intent.ACTION_DIAL, uri);
            }
        } else {
            intent = new Intent(Intent.ACTION_DIAL, uri);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("no_dialer");
        }
    }
}
