package ai.rorlabs.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 마음·관계 SNS — the person's rorlabs/sns folder through the Storage Access Framework (no storage permission at all).
 * JS (app/native/native.js → RORNative.folder): status() · request() · list({source}) · read({path}) · write({path, base64}).
 * Every call resolves {ok:true, …} or {ok:false, error:'<code>'}; nothing is thrown into the page.
 * Paths are relative to the rorlabs folder and pass FolderPaths.check (sns/&lt;source on the allow-list&gt;/&lt;name&gt;),
 * so the RORLabs records folder and anything else in the picked tree stay out of reach.
 * No file content or file names are ever logged.
 */
@CapacitorPlugin(name = "RorFolder")
public class RorFolderPlugin extends Plugin {

    private static final String PREFS = "ror-folder";
    private static final String KEY_TREE = "tree";
    private static final String KEY_ROOT = "root";
    private static final String STORAGE_AUTHORITY = "com.android.externalstorage.documents";
    private static final String INITIAL_DOC = "primary:Documents/rorlabs";
    private static final String MIME_FILE = "application/octet-stream";
    private static final int MAX_FREE_NAMES = 50;
    private static final int BUFFER = 64 * 1024;
    private static final String[] COLUMNS = {
        Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED
    };

    /** Folder work runs here so a large read never holds up the other plugins on Capacitor's thread. */
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    /** The granted tree and the document id of the rorlabs folder inside it. */
    private static final class Tree {
        final Uri uri;
        final String rootId;
        Tree(Uri uri, String rootId) { this.uri = uri; this.rootId = rootId; }
    }

    /** One child document of a folder. */
    private static final class Entry {
        final String id;
        final String name;
        final boolean dir;
        final long size;
        final long mtime;
        Entry(String id, String name, boolean dir, long size, long mtime) {
            this.id = id; this.name = name; this.dir = dir; this.size = size; this.mtime = mtime;
        }
    }

    /** A failure the page sees as {ok:false, error:code}. */
    private static final class Fail extends Exception {
        final String code;
        Fail(String code) { super(code); this.code = code; }
    }

    // ---------------------------------------------------------------------------------------------------- methods

    @PluginMethod
    public void status(PluginCall call) {
        run(call, () -> {
            Tree t = granted();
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
            Tree t = need();
            JSArray files = new JSArray();
            Entry dir = folderOf(t, source, false);
            if (dir != null) {
                for (Entry e : children(t, dir.id)) {
                    if (e.dir || !FolderPaths.listable(e.name)) continue;
                    JSObject f = new JSObject();
                    f.put("name", e.name);
                    f.put("size", e.size);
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
        run(call, () -> {
            String[] parts = parts(path);
            Tree t = need();
            Entry dir = folderOf(t, parts[1], false);
            Entry file = dir == null ? null : child(t, dir.id, parts[2], false);
            if (file == null) throw new Fail("missing");
            if (FolderPaths.tooBig(file.size)) throw new Fail("big");
            byte[] bytes = readCapped(DocumentsContract.buildDocumentUriUsingTree(t.uri, file.id));
            JSObject r = ok();
            r.put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP));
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
            byte[] bytes;
            try { bytes = Base64.decode(base64, Base64.DEFAULT); } catch (IllegalArgumentException e) { throw new Fail("data"); }
            Tree t = need();
            Entry dir = folderOf(t, parts[1], true);
            if (dir == null) throw new Fail("io");
            Uri target = FolderPaths.overwrites(parts) ? replaceTarget(t, dir.id, parts[2]) : freeTarget(t, dir.id, parts[2]);
            writeAll(target, bytes);
            return ok();
        });
    }

    // ---------------------------------------------------------------------------------------------------- the tree

    /** Keeps the picked folder: lasting read + write permission, rorlabs inside it unless it is rorlabs, then sns/&lt;each source&gt;. */
    private void adopt(Uri tree) throws Fail {
        ContentResolver cr = resolver();
        int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        try { cr.takePersistableUriPermission(tree, flags); } catch (SecurityException e) { throw new Fail("denied"); }
        String treeId = DocumentsContract.getTreeDocumentId(tree);
        Entry top = describe(tree, treeId);
        if (top == null) throw new Fail("io");
        String rootId = FolderPaths.isRoot(top.name) ? treeId : ensureDir(tree, treeId, FolderPaths.ROOT);
        String snsId = ensureDir(tree, rootId, FolderPaths.SNS);
        for (String s : FolderPaths.SOURCES) ensureDir(tree, snsId, s);
        String before = prefs().getString(KEY_TREE, null);
        prefs().edit().putString(KEY_TREE, tree.toString()).putString(KEY_ROOT, rootId).apply();
        if (before != null && !before.equals(tree.toString())) release(Uri.parse(before));
    }

    private void release(Uri old) {
        try { resolver().releasePersistableUriPermission(old, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); }
        catch (SecurityException e) { /* already gone */ }
    }

    /** The stored folder if the app still holds read + write on it and its rorlabs folder is still there; else null. */
    private Tree granted() {
        SharedPreferences p = prefs();
        String tree = p.getString(KEY_TREE, null);
        String rootId = p.getString(KEY_ROOT, null);
        if (tree == null || rootId == null) return null;
        Uri uri = Uri.parse(tree);
        boolean held = false;
        for (UriPermission perm : resolver().getPersistedUriPermissions()) {
            if (perm.getUri().equals(uri) && perm.isReadPermission() && perm.isWritePermission()) { held = true; break; }
        }
        if (!held) return null;
        try { return describe(uri, rootId) == null ? null : new Tree(uri, rootId); }
        catch (Fail | RuntimeException e) { return null; }
    }

    private Tree need() throws Fail {
        Tree t = granted();
        if (t == null) throw new Fail("none");
        return t;
    }

    /** rorlabs/sns/&lt;source&gt;, made when create is set; null when it is not there and create is off. */
    private Entry folderOf(Tree t, String source, boolean create) throws Fail {
        if (create) {
            String snsId = ensureDir(t.uri, t.rootId, FolderPaths.SNS);
            return describe(t.uri, ensureDir(t.uri, snsId, source));
        }
        Entry sns = child(t, t.rootId, FolderPaths.SNS, true);
        return sns == null ? null : child(t, sns.id, source, true);
    }

    private String ensureDir(Uri tree, String parentId, String name) throws Fail {
        Entry found = child(tree, parentId, name, true);
        if (found != null) return found.id;
        Uri made = create(tree, parentId, Document.MIME_TYPE_DIR, name);
        return DocumentsContract.getDocumentId(made);
    }

    /** screentime: the same file again, emptied first; made when it is not there yet. */
    private Uri replaceTarget(Tree t, String dirId, String name) throws Fail {
        Entry old = child(t, dirId, name, false);
        return old != null ? DocumentsContract.buildDocumentUriUsingTree(t.uri, old.id) : create(t.uri, dirId, MIME_FILE, name);
    }

    /** originals: never over a file already there — "name (2).ext" and so on, like the web. */
    private Uri freeTarget(Tree t, String dirId, String name) throws Fail {
        for (int n = 1; n <= MAX_FREE_NAMES; n++) {
            String cand = FolderPaths.freeName(name, n);
            if (child(t, dirId, cand, false) == null && child(t, dirId, cand, true) == null) return create(t.uri, dirId, MIME_FILE, cand);
        }
        throw new Fail("full");
    }

    private Uri create(Uri tree, String parentId, String mime, String name) throws Fail {
        try {
            Uri made = DocumentsContract.createDocument(resolver(), DocumentsContract.buildDocumentUriUsingTree(tree, parentId), mime, name);
            if (made == null) throw new Fail("io");
            return made;
        } catch (SecurityException e) {
            throw new Fail("denied");
        } catch (FileNotFoundException | RuntimeException e) {
            throw new Fail("io");
        }
    }

    // ---------------------------------------------------------------------------------------------------- documents

    private Entry child(Tree t, String parentId, String name, boolean dir) throws Fail {
        return child(t.uri, parentId, name, dir);
    }

    private Entry child(Uri tree, String parentId, String name, boolean dir) throws Fail {
        for (Entry e : children(tree, parentId)) if (e.dir == dir && name.equals(e.name)) return e;
        return null;
    }

    private List<Entry> children(Tree t, String parentId) throws Fail {
        return children(t.uri, parentId);
    }

    private List<Entry> children(Uri tree, String parentId) throws Fail {
        return query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId));
    }

    private Entry describe(Uri tree, String docId) throws Fail {
        List<Entry> one = query(DocumentsContract.buildDocumentUriUsingTree(tree, docId));
        return one.isEmpty() ? null : one.get(0);
    }

    private List<Entry> query(Uri uri) throws Fail {
        List<Entry> out = new ArrayList<>();
        try (Cursor c = resolver().query(uri, COLUMNS, null, null, null)) {
            if (c == null) return out;
            while (c.moveToNext()) {
                String name = c.isNull(1) ? "" : c.getString(1);
                boolean dir = Document.MIME_TYPE_DIR.equals(c.getString(2));
                long size = c.isNull(3) ? 0L : c.getLong(3);
                long mtime = c.isNull(4) ? 0L : c.getLong(4);
                out.add(new Entry(c.getString(0), name, dir, size, mtime));
            }
        } catch (SecurityException e) {
            throw new Fail("denied");
        } catch (RuntimeException e) {
            throw new Fail("io");
        }
        return out;
    }

    /** The whole file, or Fail("big") as soon as it passes the cap (the listed size can be missing or wrong). */
    private byte[] readCapped(Uri uri) throws Fail {
        try (InputStream in = resolver().openInputStream(uri)) {
            if (in == null) throw new Fail("io");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[BUFFER];
            long total = 0;
            for (int n; (n = in.read(buf)) > 0; ) {
                total += n;
                if (FolderPaths.tooBig(total)) throw new Fail("big");
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } catch (Fail f) {
            throw f;
        } catch (SecurityException e) {
            throw new Fail("denied");
        } catch (OutOfMemoryError e) {
            throw new Fail("big");
        } catch (Exception e) {
            throw new Fail("io");
        }
    }

    private void writeAll(Uri uri, byte[] bytes) throws Fail {
        OutputStream os = null;
        try {
            try { os = resolver().openOutputStream(uri, "wt"); }
            catch (IllegalArgumentException | FileNotFoundException e) { os = resolver().openOutputStream(uri, "w"); }
            if (os == null) throw new Fail("io");
            os.write(bytes);
            os.flush();
        } catch (Fail f) {
            throw f;
        } catch (SecurityException e) {
            throw new Fail("denied");
        } catch (Exception e) {
            throw new Fail("io");
        } finally {
            if (os != null) try { os.close(); } catch (Exception e) { /* nothing more to do */ }
        }
    }

    // ---------------------------------------------------------------------------------------------------- plumbing

    private interface Job { JSObject call() throws Fail; }

    /** Runs a job off the plugin thread and always resolves: {ok:true,…} or {ok:false, error}. */
    private void run(PluginCall call, Job job) {
        io.execute(() -> {
            JSObject r;
            try { r = job.call(); }
            catch (Fail f) { r = fail(f.code); }
            catch (RuntimeException e) { r = fail("io"); }
            call.resolve(r);
        });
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

    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    @Override
    protected void handleOnDestroy() {
        io.shutdown();
    }
}
