package ai.rorlabs.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.widget.Toast;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import ai.rorlabs.app.FolderDocs.Entry;
import ai.rorlabs.app.FolderDocs.Fail;
import ai.rorlabs.app.FolderDocs.Made;
import ai.rorlabs.app.FolderDocs.Tree;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.SequenceInputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

/**
 * 마음·관계 SNS — the person's rorlabs/sns folder through the Storage Access Framework (no storage permission at all).
 * JS (app/native/native.js → RORNative.folder): status() · request() · list({source}) · read({path, offset, len}) · write({path, base64}).
 * read hands over one piece of at most 8 MB per call ({ok, base64, size, eof}); the page joins the pieces.
 * Every call resolves {ok:true, …} or {ok:false, error:'<code>'}; nothing is thrown into the page.
 * Paths are relative to the rorlabs folder and pass FolderPaths.check (sns/&lt;source on the allow-list&gt;/&lt;name&gt;),
 * so the RORLabs records folder and anything else in the picked tree stay out of reach.
 * Files shared to the app (ShareReceiver → receive) are saved here too; takeShared() hands the page what was saved.
 * No file content or file names are ever logged.
 */
@CapacitorPlugin(name = "RorFolder")
public class RorFolderPlugin extends Plugin {

    private static final String STORAGE_AUTHORITY = "com.android.externalstorage.documents";
    private static final String INITIAL_DOC = "primary:Documents/rorlabs";
    /** Share notes kept for the page at most; the oldest go first (the files themselves are in the folder anyway). */
    private static final int MAX_NOTES = 50;
    private static final int COPY_BUFFER = 64 * 1024;
    static final String TOAST_UNKNOWN = "이 파일은 읽을 수 없어요";
    static final String TOAST_BIG = "파일이 너무 커요";
    static final String TOAST_FAILED = "파일을 저장하지 못했어요";
    private static final String SAVED = "saved";
    private static final String UNKNOWN = "unknown";
    private static final String BIG = "big";
    private static final String FAILED = "io";

    /** Folder work runs here so a large read never holds up the other plugins on Capacitor's thread. */
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    /** The folder itself, document by document (shared with UsageJob). */
    private FolderDocs docs;
    /** What shares saved, for the page: {source, path} per file, or {error:'none'} when no folder was linked. */
    private final List<JSObject> notes = new ArrayList<>();

    // ---------------------------------------------------------------------------------------------------- methods

    @PluginMethod
    public void status(PluginCall call) {
        run(call, () -> {
            Tree t = docs.granted();
            if (t == null) throw new Fail("none");
            JSObject r = ok();
            r.put("uri", t.uri.toString());
            return r;
        });
    }

    @PluginMethod
    public void request(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        if (Build.VERSION.SDK_INT >= 26) {
            intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildDocumentUri(STORAGE_AUTHORITY, INITIAL_DOC));
        }
        try {
            startActivityForResult(call, intent, "picked");
        } catch (ActivityNotFoundException e) {
            call.resolve(fail("nopicker"));
        }
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            call.resolve(fail("cancel"));
            return;
        }
        Uri tree = data.getData();
        run(call, () -> {
            adopt(tree);
            JSObject r = ok();
            r.put("uri", tree.toString());
            return r;
        });
    }

    @PluginMethod
    public void list(PluginCall call) {
        String source = call.getString("source");
        run(call, () -> {
            String sub;
            try { sub = FolderPaths.sub(source); } catch (IllegalArgumentException e) { throw new Fail("source"); }
            Tree t = docs.need();
            JSArray files = new JSArray();
            Entry dir = docs.folderOf(t, source, false);
            if (dir != null) {
                for (Entry e : docs.children(t, dir.id)) {
                    if (e.dir || !FolderPaths.listable(e.name)) continue;
                    JSObject f = new JSObject();
                    f.put("name", e.name);
                    f.put("size", Math.max(0L, e.size));
                    f.put("mtime", e.mtime);
                    f.put("path", sub + "/" + e.name);
                    files.put(f);
                }
            }
            JSObject r = ok();
            r.put("files", files);
            return r;
        });
    }

    @PluginMethod
    public void read(PluginCall call) {
        String path = call.getString("path");
        long offset = number(call, "offset", 0L);
        long len = number(call, "len", FolderPaths.CHUNK);
        run(call, () -> {
            String[] parts = parts(path);
            Tree t = docs.need();
            Entry dir = docs.folderOf(t, parts[1], false);
            Entry file = dir == null ? null : docs.child(t, dir.id, parts[2], false);
            if (file == null) throw new Fail("missing");
            if (FolderPaths.tooBig(file.size)) throw new Fail("big");
            long[] piece;
            try { piece = FolderPaths.range(file.size, offset, len); } catch (IllegalArgumentException e) { throw new Fail("range"); }
            byte[] bytes = docs.readPiece(DocumentsContract.buildDocumentUriUsingTree(t.uri, file.id), piece[0], (int) piece[1]);
            long end = piece[0] + bytes.length;
            if (FolderPaths.tooBig(end)) throw new Fail("big");   // the listed size was missing or wrong
            JSObject r = ok();
            r.put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP));
            r.put("size", file.size);
            r.put("eof", file.size >= 0 ? end >= file.size : bytes.length < piece[1]);
            return r;
        });
    }

    @PluginMethod
    public void write(PluginCall call) {
        String path = call.getString("path");
        String base64 = call.getString("base64");
        run(call, () -> {
            String[] parts = parts(path);
            if (base64 == null) throw new Fail("data");
            if (FolderPaths.writeTooBig(base64.length())) throw new Fail("big");
            byte[] bytes;
            try { bytes = Base64.decode(base64, Base64.DEFAULT); } catch (IllegalArgumentException e) { throw new Fail("data"); }
            docs.put(docs.need(), parts, bytes);
            return ok();
        });
    }

    // ---------------------------------------------------------------------------------------------------- the tree

    /** Keeps the picked folder: lasting read + write permission, rorlabs inside it unless it is rorlabs, then sns/&lt;each source&gt;. */
    private void adopt(Uri tree) throws Fail {
        ContentResolver cr = resolver();
        int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        try { cr.takePersistableUriPermission(tree, flags); } catch (SecurityException e) { throw new Fail("denied"); }
        String before = docs.storedTree();
        boolean same = tree.toString().equals(before);
        String rootId;
        try {
            rootId = makeTree(tree);
        } catch (Fail f) {
            if (!same) release(tree);   // keep no grant on a folder we could not set up
            throw f;
        } catch (RuntimeException e) {
            if (!same) release(tree);
            throw new Fail("io");
        }
        docs.keep(tree, rootId);
        if (before != null && !same) release(Uri.parse(before));
    }

    /** rorlabs (the picked folder itself when it is named so), then sns/&lt;each source&gt;; returns the rorlabs document id. */
    private String makeTree(Uri tree) throws Fail {
        String treeId = DocumentsContract.getTreeDocumentId(tree);
        Entry top = docs.describe(tree, treeId);
        if (top == null) throw new Fail("io");
        String rootId = FolderPaths.isRoot(top.name) ? treeId : docs.ensureDir(tree, treeId, FolderPaths.ROOT);
        String snsId = docs.ensureDir(tree, rootId, FolderPaths.SNS);
        for (String s : FolderPaths.SOURCES) docs.ensureDir(tree, snsId, s);
        return rootId;
    }

    private void release(Uri old) {
        try { resolver().releasePersistableUriPermission(old, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); }
        catch (SecurityException e) { /* already gone */ }
    }

    // ---------------------------------------------------------------------------------------------------- shared files

    /** What shares saved since the page last asked: {ok:true, items:[{source, path} | {error:'none'}]}. */
    @PluginMethod
    public void takeShared(PluginCall call) {
        JSArray items = new JSArray();
        synchronized (notes) {
            for (JSObject n : notes) items.put(n);
            notes.clear();
        }
        JSObject r = ok();
        r.put("items", items);
        call.resolve(r);
    }

    /**
     * Files shared to the app (MainActivity → ShareReceiver), saved off the main thread into rorlabs/sns/&lt;source&gt;/.
     * With no folder linked nothing is read or kept: one note {error:'none'} and the page asks to link it first.
     * Each file: the first 2 KB (or a ZIP's entry names) say the source, as on the page; unknown → not saved.
     * The copy streams straight from the sharing app into a new file with a free name (never over another file),
     * 64 MB at most; a bigger one is removed again. No copy is kept anywhere else.
     */
    void receive(List<Uri> uris, String type) {
        try {
            io.execute(() -> receiveNow(uris, type));
        } catch (RejectedExecutionException e) {
            say(TOAST_FAILED);
        }
    }

    private void receiveNow(List<Uri> uris, String type) {
        if (uris.isEmpty()) { say(TOAST_UNKNOWN); return; }
        Tree t = docs.granted();
        if (t == null) {
            JSObject none = new JSObject();
            none.put("error", "none");
            note(none);
            return;
        }
        int saved = 0, unknown = 0, big = 0, failed = 0;
        for (Uri uri : uris) {
            String r;
            try { r = shareOne(t, uri, type); }
            catch (Fail f) { r = FAILED; }
            catch (OutOfMemoryError e) { r = BIG; }
            catch (Throwable e) { r = FAILED; }
            if (SAVED.equals(r)) saved++;
            else if (BIG.equals(r)) big++;
            else if (FAILED.equals(r)) failed++;
            else unknown++;
        }
        // Photos sent along with a chat export are not exports themselves: "cannot read" only when nothing was saved.
        if (big > 0) say(TOAST_BIG);
        else if (failed > 0) say(TOAST_FAILED);
        else if (saved == 0 && unknown > 0) say(TOAST_UNKNOWN);
    }

    /** One shared file → SAVED, UNKNOWN, BIG or FAILED. */
    private String shareOne(Tree t, Uri uri, String type) throws Fail {
        if (!ShareReceiver.fromAnotherApp(getContext(), uri)) return UNKNOWN;
        ShareReceiver.SharedFile f = ShareReceiver.describe(resolver(), uri, type);
        String name = f.name, mime = f.mime;
        long size = f.size;
        byte[] head = new byte[ShareSniff.HEAD_BYTES];
        boolean zip;
        try (InputStream in = resolver().openInputStream(uri)) {
            if (in == null) return UNKNOWN;
            int n = fill(in, head);
            zip = ShareSniff.isZip(name, head, n);
            if (!zip) {
                String source = ShareSniff.detect(name, ShareSniff.headText(head, n));
                if (source == null) return UNKNOWN;
                if (FolderPaths.tooBig(size)) return BIG;
                return save(t, source, ShareSniff.fileName(name, false, mime), new SequenceInputStream(new ByteArrayInputStream(head, 0, n), in));
            }
        } catch (IOException | SecurityException | IllegalArgumentException e) {
            return UNKNOWN;
        }
        if (FolderPaths.tooBig(size)) return BIG;
        String source;
        try { source = ShareReceiver.zipSource(resolver(), uri, name); }
        catch (ShareReceiver.TooBig e) { return BIG; }
        if (source == null) return UNKNOWN;
        try (InputStream in = resolver().openInputStream(uri)) {
            if (in == null) return FAILED;
            return save(t, source, ShareSniff.fileName(name, true, mime), in);
        } catch (IOException | SecurityException | IllegalArgumentException e) {
            return FAILED;
        }
    }

    /** Streams into a new file with a free name in rorlabs/sns/&lt;source&gt;/; a partial file is removed again. */
    private String save(Tree t, String source, String name, InputStream in) throws Fail {
        Entry dir = docs.folderOf(t, source, true);
        if (dir == null) return FAILED;
        Made made = docs.freeTarget(t, dir.id, name);
        boolean done = false;
        try (OutputStream out = resolver().openOutputStream(made.uri, "w")) {
            if (out == null) return FAILED;
            byte[] buf = new byte[COPY_BUFFER];
            long total = 0;
            for (int k; (k = in.read(buf)) >= 0; ) {
                total += k;
                if (FolderPaths.tooBig(total)) return BIG;
                out.write(buf, 0, k);
            }
            out.flush();
            done = true;
        } catch (IOException | SecurityException | IllegalArgumentException e) {
            return FAILED;
        } finally {
            if (!done) docs.remove(made.uri);
        }
        JSObject n = new JSObject();
        n.put("source", source);
        n.put("path", FolderPaths.sub(source) + "/" + made.name);
        note(n);
        return SAVED;
    }

    /** Keeps a note for the page and pings it (native.js takes the notes once the page listens). */
    private void note(JSObject n) {
        synchronized (notes) {
            if (notes.size() >= MAX_NOTES) notes.remove(0);
            notes.add(n);
        }
        notifyListeners("shared", new JSObject());
    }

    private void say(String text) {
        Context app = getContext().getApplicationContext();
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(app, text, Toast.LENGTH_LONG).show());
    }

    /** Reads until buf is full or the stream ends; returns how much was read. */
    private static int fill(InputStream in, byte[] buf) throws IOException {
        int got = 0;
        while (got < buf.length) {
            int k = in.read(buf, got, buf.length - got);
            if (k < 0) break;
            got += k;
        }
        return got;
    }

    // ---------------------------------------------------------------------------------------------------- plumbing

    private interface Job { JSObject call() throws Fail; }

    /** Runs a job off the plugin thread and always resolves: {ok:true,…} or {ok:false, error}, so the page never waits forever. */
    private void run(PluginCall call, Job job) {
        try {
            io.execute(() -> call.resolve(outcome(job)));
        } catch (RejectedExecutionException e) {
            call.resolve(fail("io"));
        }
    }

    /** Out of memory (a big decode or encode) is 'big'; anything else unexpected is 'io'. */
    private static JSObject outcome(Job job) {
        try { return job.call(); }
        catch (Fail f) { return fail(f.code); }
        catch (OutOfMemoryError e) { return fail("big"); }
        catch (Throwable e) { return fail("io"); }
    }

    /** A number argument from the page (JSON may give Integer, Long or Double); dflt when it is missing or not a number. */
    private static long number(PluginCall call, String name, long dflt) {
        Object v = call.getData().opt(name);
        if (!(v instanceof Number)) return dflt;
        double d = ((Number) v).doubleValue();
        return Double.isNaN(d) || Double.isInfinite(d) ? dflt : (long) d;
    }

    private static String[] parts(String path) throws Fail {
        try { return FolderPaths.check(path); } catch (IllegalArgumentException e) { throw new Fail("path"); }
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

    private ContentResolver resolver() { return getContext().getContentResolver(); }

    @Override
    public void load() {
        docs = new FolderDocs(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        io.shutdown();
    }
}
