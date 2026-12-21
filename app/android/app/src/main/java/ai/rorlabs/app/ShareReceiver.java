package ai.rorlabs.app;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;

import androidx.core.content.IntentCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.PluginHandle;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 마음·관계 SNS — an export shared to the app from another app (KakaoTalk 내보내기, WhatsApp Export chat, a downloaded
 * ZIP or JSON): ACTION_SEND / ACTION_SEND_MULTIPLE reach MainActivity, which hands them here, both on a cold start
 * (BridgeActivity.load passes the launch intent to onNewIntent) and while running (singleTask → onNewIntent).
 * The files go to RorFolderPlugin.receive, which saves them off the main thread and tells the page.
 * Nothing is read here: only the stream addresses are collected. No names or content are logged.
 */
final class ShareReceiver {

    /** At most this many files from one share (a chat export with its photos can be hundreds). */
    static final int MAX_FILES = 50;
    private static final String PLUGIN = "RorFolder";

    private ShareReceiver() {}

    static void handle(Bridge bridge, Intent intent) {
        if (bridge == null || intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;   // reopened from recents: done already
        PluginHandle handle = bridge.getPlugin(PLUGIN);
        if (handle == null || !(handle.getInstance() instanceof RorFolderPlugin)) return;
        ((RorFolderPlugin) handle.getInstance()).receive(streams(intent), intent.getType());
    }

    /** The shared documents: EXTRA_STREAM (one or a list) and the clip data the system copies them into, without repeats. */
    private static List<Uri> streams(Intent intent) {
        Set<Uri> out = new LinkedHashSet<>();
        try {
            if (Intent.ACTION_SEND.equals(intent.getAction())) {
                Uri one = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (one != null) out.add(one);
            } else {
                List<Uri> many = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (many != null) for (Uri u : many) if (u != null) out.add(u);
            }
            ClipData clip = intent.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri u = clip.getItemAt(i).getUri();
                    if (u != null) out.add(u);
                }
            }
        } catch (RuntimeException e) {
            // a malformed extra from the sharing app: take what was read
        }
        List<Uri> list = new ArrayList<>(out);
        return list.size() > MAX_FILES ? new ArrayList<>(list.subList(0, MAX_FILES)) : list;
    }
}
