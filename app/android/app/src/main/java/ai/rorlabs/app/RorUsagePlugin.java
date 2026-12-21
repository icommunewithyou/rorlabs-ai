package ai.rorlabs.app;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import ai.rorlabs.app.FolderDocs.Fail;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

/**
 * 마음·관계 SNS — SNS screen time and the blog feed, collected by the app (UsageJob, UsageWorker).
 * JS (app/native/native.js → RORNative.usage):
 * <ul>
 *   <li>status() → {ok, supported, granted, on, linked, last?, blog}: Usage Access granted, turned on by the page, folder linked,
 *       the time of the last collection, the feed address kept ('' for none).</li>
 *   <li>request() → only opens the Usage Access screen in Settings when access is not granted (it cannot be granted in the
 *       app); resolves with status() once the person comes back. It turns nothing on: refusing, or never pressing 동의,
 *       leaves the app as it was.</li>
 *   <li>start() → screen time on (the page calls it on 동의): the daily run is scheduled and, with access granted, one run
 *       goes now. Resolves with status().</li>
 *   <li>stop() → screen time off; the daily run goes when there is no feed address either. Files already written stay.</li>
 *   <li>collectNow() → one collection now, off the main thread: {ok, days}.</li>
 *   <li>setBlog({url}) → keeps a Naver or Tistory feed address (BlogUrl) and fetches it soon; '' forgets it. The page calls it
 *       on 동의 only.</li>
 * </ul>
 * Every call resolves {ok:true, …} or {ok:false, error:'&lt;code&gt;'}; nothing is thrown into the page.
 */
@CapacitorPlugin(name = "RorUsage")
public class RorUsagePlugin extends Plugin {

    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void status(PluginCall call) {
        run(call, this::state);
    }

    @PluginMethod
    public void request(PluginCall call) {
        if (!UsageJob.supported()) { call.resolve(fail("old")); return; }
        if (UsageJob.granted(getContext())) { run(call, this::state); return; }
        try {
            startActivityForResult(call, new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS), "back");
        } catch (ActivityNotFoundException e) {
            call.resolve(fail("nosettings"));
        }
    }

    /** Back from Settings (it always says "cancelled"): whatever the person chose is what status() now says. */
    @ActivityCallback
    private void back(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Context c = getContext();
        if (UsageJob.on(c) && UsageJob.supported() && UsageJob.granted(c)) UsageJob.runSoon(c);
        run(call, this::state);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!UsageJob.supported()) { call.resolve(fail("old")); return; }
        Context c = getContext();
        UsageJob.setOn(c, true);
        UsageJob.schedule(c);
        if (UsageJob.granted(c)) UsageJob.runSoon(c);
        run(call, this::state);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext();
        UsageJob.setOn(c, false);
        UsageJob.unscheduleIfIdle(c);
        call.resolve(ok());
    }

    @PluginMethod
    public void collectNow(PluginCall call) {
        run(call, () -> {
            JSObject r = ok();
            r.put("days", UsageJob.collect(getContext()));
            return r;
        });
    }

    @PluginMethod
    public void setBlog(PluginCall call) {
        String url = call.getString("url", "");
        Context c = getContext();
        JSObject r = ok();
        if (url == null || url.trim().isEmpty()) {
            UsageJob.setBlog(c, null);
            UsageJob.unscheduleIfIdle(c);
            r.put("url", "");
            call.resolve(r);
            return;
        }
        String kept = BlogUrl.check(url);
        if (kept == null) { call.resolve(fail("url")); return; }
        UsageJob.setBlog(c, kept);
        UsageJob.schedule(c);
        UsageJob.runSoon(c);
        r.put("url", kept);
        call.resolve(r);
    }

    // ---------------------------------------------------------------------------------------------------- plumbing

    private JSObject state() {
        Context c = getContext();
        boolean supported = UsageJob.supported();
        JSObject r = ok();
        r.put("supported", supported);
        r.put("granted", supported && UsageJob.granted(c));
        r.put("on", UsageJob.on(c));
        r.put("linked", new FolderDocs(c).granted() != null);
        long last = UsageJob.last(c);
        if (last > 0) r.put("last", last);
        String blog = UsageJob.blog(c);
        r.put("blog", blog == null ? "" : blog);
        return r;
    }

    private interface Job { JSObject call() throws Fail; }

    /** Off the plugin thread, and always resolved: {ok:true,…} or {ok:false, error}. */
    private void run(PluginCall call, Job job) {
        try {
            io.execute(() -> call.resolve(outcome(job)));
        } catch (RejectedExecutionException e) {
            call.resolve(fail("io"));
        }
    }

    private static JSObject outcome(Job job) {
        try { return job.call(); }
        catch (Fail f) { return fail(f.code); }
        catch (OutOfMemoryError e) { return fail("big"); }
        catch (Throwable e) { return fail("io"); }
    }

    private static JSObject ok() {
        JSObject r = new JSObject();
        r.put("ok", true);
        return r;
    }

    private static JSObject fail(String code) {
        JSObject r = new JSObject();
        r.put("ok", false);
        r.put("error", code);
        return r;
    }

    @Override
    protected void handleOnDestroy() {
        io.shutdown();
    }
}
