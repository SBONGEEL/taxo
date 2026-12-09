package ly.tajora.admin;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * <b>نسخةُ تطبيق المشرف</b> من {@code ly.tajora.driver.MediaSavePlugin} (أمرُ المالك ٢٠٢٦-١٢-٠٩ الخامسَ عشر/١ — تنزيلُ بطاقات المؤسِّس
 * لم يكن يعمل في WebView: رابطُ {@code download} لا أثرَ له هناك)، ومعها {@code open} لزرّ «فتح» في تنبيه «تم الحفظ».
 *
 * <p><b>«حفظ في المعرض» و«مشاركة» بالملفّ نفسِه</b> (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع/ج، SPEC §١٤٩) — بدلَ «احفظ الصورة بلقطة شاشة».
 *
 * <p>الصورُ إلى {@code Pictures/TAXO} والـPDF إلى {@code Download/TAXO} عبر {@code MediaStore} (أندرويد ١٠ فما فوق، <b>بلا إذن
 * تخزين</b>)، وما دونه إلى مجلّد التطبيق في الصور ثمّ يُعرَّف به الماسحُ. والمشاركةُ تكتب الملفَّ في الذاكرة المؤقّتة وتعطيه
 * بـ{@code FileProvider} لورقة النظام — <b>والملفُّ بدقّته كاملةً</b> لا لقطةَ شاشة.
 */
@CapacitorPlugin(name = "MediaSave")
public class MediaSavePlugin extends Plugin {
    private Uri lastUri;


    private static String safeName(String name) {
        String cleaned = name == null ? "" : name.replaceAll("[^A-Za-z0-9._-]", "_");
        return cleaned.isEmpty() ? "taxo-file" : cleaned;
    }

    private static byte[] bytesOf(PluginCall call) {
        String data = call.getString("data");
        if (data == null) return null;
        try {
            return Base64.decode(data, Base64.DEFAULT);
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        byte[] bytes = bytesOf(call);
        String name = safeName(call.getString("fileName"));
        String mime = call.getString("mime", "image/png");
        if (bytes == null) {
            call.reject("لا ملفّ");
            return;
        }
        boolean image = mime.startsWith("image/");
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                values.put(
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    (image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS) + "/TAXO"
                );
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri collection = image
                    ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                    : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                Uri uri = resolver.insert(collection, values);
                if (uri == null) {
                    call.reject("تعذّر الحفظ");
                    return;
                }
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) throw new java.io.IOException("stream");
                    out.write(bytes);
                }
                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(uri, values, null, null);
                lastUri = uri;
            } else {
                File dir = new File(
                    getContext().getExternalFilesDir(image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOCUMENTS),
                    "TAXO"
                );
                if (!dir.exists() && !dir.mkdirs()) throw new java.io.IOException("dir");
                File file = new File(dir, name);
                try (FileOutputStream out = new FileOutputStream(file)) {
                    out.write(bytes);
                }
                MediaScannerConnection.scanFile(getContext(), new String[] { file.getAbsolutePath() }, new String[] { mime }, null);
                lastUri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            }
            JSObject result = new JSObject();
            result.put("saved", true);
            result.put("folder", image ? "Pictures/TAXO" : "Download/TAXO");
            result.put("uri", lastUri == null ? "" : lastUri.toString());
            call.resolve(result);
        } catch (Exception error) {
            call.reject("تعذّر الحفظ");
        }
    }

    @PluginMethod
    public void share(PluginCall call) {
        byte[] bytes = bytesOf(call);
        String name = safeName(call.getString("fileName"));
        String mime = call.getString("mime", "image/png");
        String text = call.getString("text", "");
        if (bytes == null) {
            call.reject("لا ملفّ");
            return;
        }
        try {
            File dir = new File(getContext().getCacheDir(), "shared");
            if (!dir.exists() && !dir.mkdirs()) throw new java.io.IOException("dir");
            File file = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            if (text != null && !text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, null);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            JSObject result = new JSObject();
            result.put("shared", true);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("تعذّرت المشاركة");
        }
    }

    /** «فتح» من تنبيه «تم الحفظ»: يفتح الملفَّ المحفوظ بتطبيق النظام المناسب (المعرض أو قارئ PDF). */
    @PluginMethod
    public void open(PluginCall call) {
        String raw = call.getString("uri", "");
        String mime = call.getString("mime", "image/png");
        if (raw == null || raw.isEmpty()) {
            call.reject("لا ملفَّ محفوظاً لفتحه");
            return;
        }
        try {
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.setDataAndType(Uri.parse(raw), mime);
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(Intent.createChooser(view, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            JSObject result = new JSObject();
            result.put("opened", true);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("لا تطبيقَ يفتح هذا الملفّ");
        }
    }
}
