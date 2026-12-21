package ai.rorlabs.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.content.pm.ProviderInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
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

import java.io.ByteArrayInputStream;
import java.io.FileNotFoundException;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.SequenceInputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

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

    private static final String PREFS = "ror-folder";
    private static final String KEY_TREE = "tree";
    private static final String KEY_ROOT = "root";
    private static final String STORAGE_AUTHORITY = "com.android.externalstorage.documents";
    private static final String INITIAL_DOC = "primary:Documents/rorlabs";
    private static final String MIME_FILE = "application/octet-stream";
    private static final int MAX_FREE_NAMES = 50;
    /** Share notes kept for the page at most; the oldest go first (the files themselves are in the folder anyway). */
    private static final int MAX_NOTES = 50;
    /** A ZIP with more entries than this is judged on the first ones. */
    private static final int MAX_ZIP_NAMES = 20000;
    private static final int COPY_BUFFER = 64 * 1024;
    static final String TOAST_UNKNOWN = "이 파일은 읽을 수 없어요";
    static final String TOAST_BIG = "파일이 너무 커요";
    static final String TOAST_FAILED = "파일을 저장하지 못했어요";
    private static final String SAVED = "saved";
    private static final String UNKNOWN = "unknown";
    private static final String BIG = "big";
    private static final String FAILED = "io";
    private static final String[] COLUMNS = {
        Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED
    };

    /** Folder work runs here so a large read never holds up the other plugins on Capacitor's thread. */
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    /** What shares saved, for the page: {source, path} per file, or {error:'none'} when no folder was linked. */
    private final List<JSObject> notes = new ArrayList<>();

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

    /** A file made in a folder, and the name it got. */
    private static final class Made {
        final Uri uri;
        final String name;
        Made(Uri uri, String name) { this.uri = uri; this.name = name; }
    }

    /** What the sharing app says about a shared document: display name (or null), size (-1: not said), type (or null). */
    private static final class SharedFile {
        final String name;
        final long size;
        final String mime;
        SharedFile(String name, long size, String mime) { this.name = name; this.size = size; this.mime = mime; }
    }

    /** A shared stream went past FolderPaths.MAX_READ. */
    private static final class TooBig extends IOException {
        TooBig() { super("big"); }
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
            Tree t = need();
            Entry dir = folderOf(t, parts[1], false);
            Entry file = dir == null ? null : child(t, dir.id, parts[2], false);
            if (file == null) throw new Fail("missing");
            if (FolderPaths.tooBig(file.size)) throw new Fail("big");
            long[] piece;
            try { piece = FolderPaths.range(file.size, offset, len); } catch (IllegalArgumentException e) { throw new Fail("range"); }
            byte[] bytes = readPiece(DocumentsContract.buildDocumentUriUsingTree(t.uri, file.id), piece[0], (int) piece[1]);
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
            Tree t = need();
            Entry dir = folderOf(t, parts[1], true);
            if (dir == null) throw new Fail("io");
            if (FolderPaths.overwrites(parts)) replace(t, dir.id, parts[2], bytes);
            else writeNew(freeTarget(t, dir.id, parts[2]).uri, bytes);
            return ok();
        });
    }

    // ---------------------------------------------------------------------------------------------------- the tree

    /** Keeps the picked folder: lasting read + write permission, rorlabs inside it unless it is rorlabs, then sns/&lt;each source&gt;. */
    private void adopt(Uri tree) throws Fail {
        ContentResolver cr = resolver();
        int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        try { cr.takePersistableUriPermission(tree, flags); } catch (SecurityException e) { throw new Fail("denied"); }
        String before = prefs().getString(KEY_TREE, null);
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
        prefs().edit().putString(KEY_TREE, tree.toString()).putString(KEY_ROOT, rootId).apply();
        if (before != null && !same) release(Uri.parse(before));
    }

    /** rorlabs (the picked folder itself when it is named so), then sns/&lt;each source&gt;; returns the rorlabs document id. */
    private String makeTree(Uri tree) throws Fail {
        String treeId = DocumentsContract.getTreeDocumentId(tree);
        Entry top = describe(tree, treeId);
        if (top == null) throw new Fail("io");
        String rootId = FolderPaths.isRoot(top.name) ? treeId : ensureDir(tree, treeId, FolderPaths.ROOT);
        String snsId = ensureDir(tree, rootId, FolderPaths.SNS);
        for (String s : FolderPaths.SOURCES) ensureDir(tree, snsId, s);
        return rootId;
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

    /**
     * screentime: the same file again with nothing of the old content left. "wt" empties it; a provider that does not take
     * "wt" gets the old file deleted and a fresh one made. Made when it is not there yet.
     */
    private void replace(Tree t, String dirId, String name, byte[] bytes) throws Fail {
        Entry old = child(t, dirId, name, false);
        if (old == null) { writeNew(create(t.uri, dirId, MIME_FILE, name), bytes); return; }
        Uri uri = DocumentsContract.buildDocumentUriUsingTree(t.uri, old.id);
        if (writeTruncated(uri, bytes)) return;
        try {
            if (!DocumentsContract.deleteDocument(resolver(), uri)) throw new Fail("io");
        } catch (SecurityException e) {
            throw new Fail("denied");
        } catch (FileNotFoundException | RuntimeException e) {
            throw new Fail("io");
        }
        writeNew(create(t.uri, dirId, MIME_FILE, name), bytes);
    }

    /** originals: never over a file already there — "name (2).ext" and so on, like the web. */
    private Made freeTarget(Tree t, String dirId, String name) throws Fail {
        for (int n = 1; n <= MAX_FREE_NAMES; n++) {
            String cand = FolderPaths.freeName(name, n);
            if (child(t, dirId, cand, false) == null && child(t, dirId, cand, true) == null) return new Made(create(t.uri, dirId, MIME_FILE, cand), cand);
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
        Tree t = granted();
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
        if (!fromAnotherApp(uri)) return UNKNOWN;
        SharedFile f = describeShared(uri, type);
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
        try { source = zipSource(uri, name); }
        catch (TooBig e) { return BIG; }
        if (source == null) return UNKNOWN;
        try (InputStream in = resolver().openInputStream(uri)) {
            if (in == null) return FAILED;
            return save(t, source, ShareSniff.fileName(name, true, mime), in);
        } catch (IOException | SecurityException | IllegalArgumentException e) {
            return FAILED;
        }
    }

    /** Only content:// from another app: never a file:// path, never this app's own provider (its private files). */
    private boolean fromAnotherApp(Uri uri) {
        if (uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) return false;
        String authority = uri.getAuthority();
        String own = getContext().getPackageName();
        if (authority == null || authority.isEmpty() || authority.startsWith(own)) return false;
        try {
            ProviderInfo p = getContext().getPackageManager().resolveContentProvider(authority, 0);
            return p == null || !own.equals(p.packageName);
        } catch (RuntimeException e) {
            return false;
        }
    }

    private SharedFile describeShared(Uri uri, String type) {
        String name = null;
        long size = -1L;
        try (Cursor c = resolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                if (!c.isNull(0)) name = c.getString(0);
                if (!c.isNull(1)) size = c.getLong(1);
            }
        } catch (RuntimeException e) {
            // the provider does not say: the head decides, the copy counts the size
        }
        String mime = null;
        try { mime = resolver().getType(uri); } catch (RuntimeException e) { /* not known */ }
        return new SharedFile(name, size, mime != null ? mime : type);
    }

    /** The source of a shared ZIP from its entry names only (ShareSniff.detectZip); null when not an export. */
    private String zipSource(Uri uri, String name) throws TooBig {
        try {
            return zipSource(uri, name, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            // names that are not UTF-8 (an old Windows ZIP): their ASCII parts still show the layout
            try { return zipSource(uri, name, StandardCharsets.ISO_8859_1); } catch (IllegalArgumentException again) { return null; }
        }
    }

    private String zipSource(Uri uri, String name, Charset charset) throws TooBig {
        List<String> names = new ArrayList<>();
        List<Long> sizes = new ArrayList<>();
        try (InputStream raw = resolver().openInputStream(uri)) {
            if (raw == null) return null;
            ZipInputStream zin = new ZipInputStream(new Capped(raw), charset);
            ZipEntry e;
            while (names.size() < MAX_ZIP_NAMES && (e = zin.getNextEntry()) != null) {
                if (e.isDirectory()) continue;
                names.add(e.getName());
                sizes.add(e.getSize());
            }
        } catch (TooBig e) {
            throw e;
        } catch (IOException | SecurityException e) {
            if (names.isEmpty()) return null;   // not a ZIP, or broken before any name: judged on what was read
        }
        return ShareSniff.detectZip(name, names, sizes);
    }

    /** Streams into a new file with a free name in rorlabs/sns/&lt;source&gt;/; a partial file is removed again. */
    private String save(Tree t, String source, String name, InputStream in) throws Fail {
        Entry dir = folderOf(t, source, true);
        if (dir == null) return FAILED;
        Made made = freeTarget(t, dir.id, name);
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
            if (!done) remove(made.uri);
        }
        JSObject n = new JSObject();
        n.put("source", source);
        n.put("path", FolderPaths.sub(source) + "/" + made.name);
        note(n);
        return SAVED;
    }

    private void remove(Uri uri) {
        try { DocumentsContract.deleteDocument(resolver(), uri); }
        catch (FileNotFoundException | RuntimeException e) { /* nothing more to do */ }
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

    /** Throws TooBig once more than FolderPaths.MAX_READ bytes went through (a ZIP whose size the provider did not say). */
    private static final class Capped extends FilterInputStream {
        private long total;
        Capped(InputStream in) { super(in); }
        @Override public int read() throws IOException {
            int b = super.read();
            if (b >= 0) count(1);
            return b;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            int k = super.read(b, off, len);
            if (k > 0) count(k);
            return k;
        }
        @Override public long skip(long n) throws IOException {
            long k = super.skip(n);
            if (k > 0) count(k);
            return k;
        }
        private void count(long k) throws TooBig {
            total += k;
            if (FolderPaths.tooBig(total)) throw new TooBig();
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
                long size = c.isNull(3) ? -1L : c.getLong(3);   // -1: the provider does not say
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

    /** count bytes from offset into an array of exactly that size (shorter only when the file ends first). */
    private byte[] readPiece(Uri uri, long offset, int count) throws Fail {
        try (InputStream in = resolver().openInputStream(uri)) {
            if (in == null) throw new Fail("io");
            for (long left = offset; left > 0; ) {
                long skipped = in.skip(left);
                if (skipped <= 0) {
                    if (in.read() < 0) return new byte[0];
                    skipped = 1;
                }
                left -= skipped;
            }
            byte[] buf = new byte[count];
            int got = 0;
            while (got < count) {
                int n = in.read(buf, got, count - got);
                if (n < 0) break;
                got += n;
            }
            return got == count ? buf : Arrays.copyOf(buf, got);
        } catch (Fail f) {
            throw f;
        } catch (SecurityException e) {
            throw new Fail("denied");
        } catch (IOException | RuntimeException e) {
            throw new Fail("io");
        }
    }

    /** false when the provider does not take "wt" (the caller then deletes and makes the file again). */
    private boolean writeTruncated(Uri uri, byte[] bytes) throws Fail {
        OutputStream os;
        try { os = resolver().openOutputStream(uri, "wt"); }
        catch (SecurityException e) { throw new Fail("denied"); }
        catch (FileNotFoundException | IllegalArgumentException | UnsupportedOperationException e) { return false; }
        if (os == null) return false;
        writeAndClose(os, bytes);
        return true;
    }

    /** Into a file just made (empty), so plain "w" leaves nothing behind. */
    private void writeNew(Uri uri, byte[] bytes) throws Fail {
        OutputStream os;
        try { os = resolver().openOutputStream(uri, "w"); }
        catch (SecurityException e) { throw new Fail("denied"); }
        catch (FileNotFoundException | RuntimeException e) { throw new Fail("io"); }
        if (os == null) throw new Fail("io");
        writeAndClose(os, bytes);
    }

    private static void writeAndClose(OutputStream os, byte[] bytes) throws Fail {
        try (OutputStream out = os) {
            out.write(bytes);
            out.flush();
        } catch (SecurityException e) {
            throw new Fail("denied");
        } catch (IOException | RuntimeException e) {
            throw new Fail("io");
        }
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

    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    @Override
    protected void handleOnDestroy() {
        io.shutdown();
    }
}
