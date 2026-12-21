package ai.rorlabs.app;

import android.Manifest;
import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;

import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import ai.rorlabs.app.FolderDocs.Fail;
import ai.rorlabs.app.FolderDocs.Tree;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.SortedMap;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.HttpsURLConnection;

/**
 * 마음·관계 SNS — what the app collects by itself, for UsageWorker (once a day) and RorUsagePlugin (the page's calls).
 *
 * <p>Screen time: written only when all three hold — Usage Access is granted (Settings), the page turned it on
 * (request() sets 'on', stop() clears it) and the rorlabs folder is linked. Each run reads the usage events of the last
 * 7 local days (the phone keeps them only for a short while), turns them into minutes and night minutes per SNS app
 * (UsageMath) and rewrites those days in their month files rorlabs/sns/screentime/YYYY-MM.json (UsageFile): the file is read,
 * the days replaced, the file overwritten. The oldest day of the window only fills a gap (the phone may no longer hold all of
 * it; yesterday's run wrote it whole). Only the nine SNS package names are compared; no app list is read.
 *
 * <p>Blog: the feed address the person gave (BlogUrl) is fetched every 30 days over HTTPS (5 MB, 15 s, same-host redirects
 * only) into rorlabs/sns/blog/YYYY-MM-DD.xml, when the folder is linked. A failed fetch is tried again the next day.
 *
 * <p>Nothing is logged; nothing leaves the phone except the one feed request.
 */
final class UsageJob {

    static final String WORK = "ror-usage";
    static final String WORK_NOW = "ror-usage-now";
    static final int DAYS = 7;
    private static final String PREFS = "ror-usage";
    private static final String KEY_ON = "on";
    private static final String KEY_DEVICE = "device";
    private static final String KEY_BLOG = "blog";
    private static final String KEY_BLOG_AT = "blogAt";
    private static final String KEY_LAST = "last";
    private static final int HEAD_BYTES = 2048;
    private static final int READ_BUFFER = 16 * 1024;
    /** One collection at a time (the daily run and collectNow may meet): both rewrite the same month files. */
    private static final Object LOCK = new Object();

    private UsageJob() {}

    // ---------------------------------------------------------------------------------------------------- state

    /** java.time (UsageMath) needs API 26; on 24–25 screen time is not collected (the blog feed still is). */
    static boolean supported() {
        return Build.VERSION.SDK_INT >= 26;
    }

    /** Whether Usage Access is on for this app (Settings → Usage access). */
    static boolean granted(Context c) {
        AppOpsManager ops = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
        if (ops == null) return false;
        int mode = Build.VERSION.SDK_INT >= 29
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName())
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName());
        if (mode == AppOpsManager.MODE_DEFAULT) return c.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED;
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    static boolean on(Context c) { return prefs(c).getBoolean(KEY_ON, false); }

    static void setOn(Context c, boolean on) { prefs(c).edit().putBoolean(KEY_ON, on).apply(); }

    static long last(Context c) { return prefs(c).getLong(KEY_LAST, 0L); }

    /** The feed address kept (already checked by BlogUrl), or null. */
    static String blog(Context c) { return BlogUrl.check(prefs(c).getString(KEY_BLOG, null)); }

    /** A new address is fetched on the next run; null forgets the address. */
    static void setBlog(Context c, String url) {
        SharedPreferences.Editor e = prefs(c).edit().remove(KEY_BLOG_AT);
        if (url == null) e.remove(KEY_BLOG); else e.putString(KEY_BLOG, url);
        e.apply();
    }

    /**
     * This phone's own id in the month files (and their names): 16 letters and digits, not the page's sync id. Derived from
     * ANDROID_ID, so a reinstall or cleared data gives the same id and the same file; a random one when there is no usable
     * ANDROID_ID. Kept once made.
     */
    static synchronized String device(Context c) {
        SharedPreferences p = prefs(c);
        String id = p.getString(KEY_DEVICE, null);
        if (UsageFile.validDevice(id)) return id;
        String androidId;
        try { androidId = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ANDROID_ID); }
        catch (RuntimeException e) { androidId = null; }
        id = UsageFile.deviceFrom(androidId);
        if (id == null) id = UsageFile.newDevice(new SecureRandom());
        p.edit().putString(KEY_DEVICE, id).commit();
        return id;
    }

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // ---------------------------------------------------------------------------------------------------- scheduling

    /** One daily run, kept if it is already there; only "battery not low" is asked of the phone. */
    static void schedule(Context c) {
        Constraints k = new Constraints.Builder().setRequiresBatteryNotLow(true).build();
        PeriodicWorkRequest daily = new PeriodicWorkRequest.Builder(UsageWorker.class, 1, TimeUnit.DAYS).setConstraints(k).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, daily);
    }

    /** One run now (after access was granted or a feed address given). */
    static void runSoon(Context c) {
        WorkManager.getInstance(c).enqueueUniqueWork(WORK_NOW, ExistingWorkPolicy.REPLACE, new OneTimeWorkRequest.Builder(UsageWorker.class).build());
    }

    /** With screen time off and no feed address there is nothing left to do: the daily run goes. */
    static void unscheduleIfIdle(Context c) {
        if (on(c) || blog(c) != null) return;
        WorkManager w = WorkManager.getInstance(c);
        w.cancelUniqueWork(WORK);
        w.cancelUniqueWork(WORK_NOW);
    }

    // ---------------------------------------------------------------------------------------------------- the run

    /** The worker's run: screen time, then the feed when due. A part that cannot run now is simply skipped. */
    static void runAll(Context c) {
        try { collect(c); } catch (Throwable e) { /* not on, not granted, no folder, a provider error: the next run tries again */ }
        try { fetchBlog(c); } catch (Throwable e) { /* offline, not a feed, not linked: the next run tries again */ }
    }

    /**
     * Collects the last 7 days into this phone's month files; returns how many days were written. A month file under this
     * phone's name that holds another id is left alone (its days are not this phone's to relabel).
     */
    static int collect(Context c) throws Fail {
        if (!supported()) throw new Fail("old");
        if (!on(c)) throw new Fail("off");
        if (!granted(c)) throw new Fail("denied");
        FolderDocs docs = new FolderDocs(c);
        Tree t = docs.need();
        synchronized (LOCK) {
            long now = System.currentTimeMillis();
            ZoneId zone = ZoneId.systemDefault();
            long from = UsageMath.windowStart(now, zone, DAYS);
            SortedMap<String, SortedMap<String, UsageMath.Day>> fresh = UsageMath.collect(events(c, from, now), from, now, zone);
            if (fresh.isEmpty()) return 0;
            Set<String> weak = new HashSet<>();
            weak.add(fresh.firstKey());
            String device = device(c);
            int written = 0;
            for (String month : UsageFile.months(fresh)) {
                String[] parts = FolderPaths.check(UsageFile.path(month, device));
                byte[] old = docs.readSmall(t, parts, UsageFile.MAX_BYTES);
                String text = old == null ? null : new String(old, StandardCharsets.UTF_8);
                if (!UsageFile.owned(text, device)) continue;
                String json = UsageFile.write(device, UsageFile.merge(UsageFile.parse(text, month), fresh, month, weak));
                docs.put(t, parts, json.getBytes(StandardCharsets.UTF_8));
                for (String day : fresh.keySet()) if (day.startsWith(month + "-")) written++;
            }
            prefs(c).edit().putLong(KEY_LAST, now).apply();
            return written;
        }
    }

    /** The SNS apps' events and every cut (screen off, lock screen, shutdown, any app coming to the front) between from and to. */
    private static List<UsageMath.Event> events(Context c, long from, long to) throws Fail {
        UsageStatsManager usm = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) throw new Fail("io");
        List<UsageMath.Event> out = new ArrayList<>();
        UsageEvents all = usm.queryEvents(from, to);
        if (all == null) return out;
        UsageEvents.Event e = new UsageEvents.Event();
        while (all.hasNextEvent()) {
            if (!all.getNextEvent(e)) break;
            int type = e.getEventType();
            String pkg = e.getPackageName();
            if (UsageMath.wanted(pkg, type)) {
                out.add(new UsageMath.Event(pkg, e.getClassName(), type, e.getTimeStamp()));
            }
        }
        return out;
    }

    // ---------------------------------------------------------------------------------------------------- the blog feed

    /** Fetches the feed when an address is kept and 30 days have passed; true when a file was saved. */
    static boolean fetchBlog(Context c) throws Fail {
        String url = blog(c);
        if (url == null) return false;
        long now = System.currentTimeMillis();
        if (!BlogUrl.due(prefs(c).getLong(KEY_BLOG_AT, 0L), now)) return false;
        FolderDocs docs = new FolderDocs(c);
        Tree t = docs.need();
        byte[] body = download(url);
        String head = new String(body, 0, Math.min(body.length, HEAD_BYTES), StandardCharsets.UTF_8);
        if (!BlogUrl.isFeed(head)) throw new Fail("feed");
        String day = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date(now));
        docs.put(t, FolderPaths.check(BlogUrl.path(day)), body);
        prefs(c).edit().putLong(KEY_BLOG_AT, now).apply();
        return true;
    }

    /** GET over HTTPS: 15 s in all, 5 MB at most, redirects only to the same host (BlogUrl.redirect). */
    private static byte[] download(String url) throws Fail {
        long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(BlogUrl.TIMEOUT_MS);
        String at = url;
        for (int hop = 0; hop <= BlogUrl.MAX_REDIRECTS; hop++) {
            if (System.nanoTime() > deadline) throw new Fail("timeout");
            HttpURLConnection conn;
            try { conn = (HttpURLConnection) new URL(at).openConnection(); }
            catch (IOException | ClassCastException e) { throw new Fail("net"); }
            try {
                if (!(conn instanceof HttpsURLConnection)) throw new Fail("url");
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(left(deadline));
                conn.setReadTimeout(left(deadline));
                conn.setUseCaches(false);
                conn.setRequestProperty("Accept", "application/rss+xml, application/atom+xml, application/xml, text/xml");
                int code = conn.getResponseCode();
                if (code >= 300 && code < 400) {
                    at = BlogUrl.redirect(at, conn.getHeaderField("Location"));
                    if (at == null) throw new Fail("redirect");
                    continue;
                }
                if (code != HttpURLConnection.HTTP_OK) throw new Fail("http");
                if (conn.getContentLengthLong() > BlogUrl.MAX_BYTES) throw new Fail("big");
                try (InputStream in = conn.getInputStream()) {
                    return readCapped(conn, in, deadline);
                }
            } catch (IOException | RuntimeException e) {
                throw new Fail("net");
            } finally {
                conn.disconnect();
            }
        }
        throw new Fail("redirect");
    }

    /** Reads at most MAX_BYTES; each read may wait only for what is left of the 15 s, so a slow trickle cannot outlast it. */
    private static byte[] readCapped(HttpURLConnection conn, InputStream in, long deadline) throws IOException, Fail {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[READ_BUFFER];
        while (true) {
            conn.setReadTimeout(left(deadline));
            int n = in.read(buf);
            if (n < 0) break;
            if (out.size() + n > BlogUrl.MAX_BYTES) throw new Fail("big");
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    /** Milliseconds left until the deadline (at least 1: 0 would mean "wait forever"); Fail("timeout") when none are. */
    private static int left(long deadline) throws Fail {
        long ms = TimeUnit.NANOSECONDS.toMillis(deadline - System.nanoTime());
        if (ms <= 0) throw new Fail("timeout");
        return (int) Math.min(Integer.MAX_VALUE, ms);
    }
}
