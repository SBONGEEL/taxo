package com.capacitorjs.plugins.pushnotifications;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import ly.tajora.push.PushHub;

/**
 * <b>خدمةُ ملحق الغلاف باسمها نفسِه</b> — فتُبنى {@code CallMessagingService} من ملفّ التطبيق الحاليّ بلا تعديل: ترثها وتمرّر إليها
 * كلَّ رسالة. وما كان يذهب إلى صفحة الويب يذهب هنا إلى {@link PushHub}.
 */
public class MessagingService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        PushHub.received(remoteMessage);
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        PushHub.token(token);
    }
}
