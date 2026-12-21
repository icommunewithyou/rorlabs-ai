package ai.rorlabs.app;

import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * The person's rorlabs folder, document by document (Storage Access Framework), for RorFolderPlugin (the page's calls,
 * shares) and UsageJob (screen time and the blog feed, written in the background). The granted tree and the id of the
 * rorlabs folder inside it are kept in SharedPreferences 'ror-folder'. Every failure is a {@link Fail} with the code the
 * page sees. No file content or file names are ever logged.
 */
final class FolderDocs {

    private static final String PREFS = "ror-folder";
    private static final String KEY_TREE = "tree";
    private static final String KEY_ROOT = "root";
    private static final String MIME_FILE = "application/octet-stream";
    private static final int MAX_FREE_NAMES = 50;
    private static final String[] COLUMNS = {
        Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED
    };

    /** The granted tree and the document id of the rorlabs folder inside it. */
    static final class Tree {
        final Uri uri;
        final String rootId;
        Tree(Uri uri, String rootId) { this.uri = uri; this.rootId = rootId; }
    }

    /** One child document of a folder. */
    static final class Entry {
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
    static final class Made {
        final Uri uri;
        final String name;
        Made(Uri uri, String name) { this.uri = uri; this.name = name; }
    }

    /** A failure the page sees as {ok:false, error:code}. */
    static final class Fail extends Exception {
        final String code;
        Fail(String code) { super(code); this.code = code; }
    }

    private final Context app;

    FolderDocs(Context context) {
        this.app = context.getApplicationContext();
    }

    ContentResolver resolver() { return app.getContentResolver(); }

    private SharedPreferences prefs() { return app.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    // ---------------------------------------------------------------------------------------------------- the tree

    /** The tree kept last (a string Uri), or null. */
    String storedTree() { return prefs().getString(KEY_TREE, null); }

    void keep(Uri tree, String rootId) {
        prefs().edit().putString(KEY_TREE, tree.toString()).putString(KEY_ROOT, rootId).apply();
    }

    /** The stored folder if the app still holds read + write on it and its rorlabs folder is still there; else null. */
    Tree granted() {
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

    Tree need() throws Fail {
        Tree t = granted();
        if (t == null) throw new Fail("none");
        return t;
    }

    /** rorlabs/sns/&lt;source&gt;, made when create is set; null when it is not there and create is off. */
    Entry folderOf(Tree t, String source, boolean create) throws Fail {
        if (create) {
            String snsId = ensureDir(t.uri, t.rootId, FolderPaths.SNS);
            return describe(t.uri, ensureDir(t.uri, snsId, source));
        }
        Entry sns = child(t, t.rootId, FolderPaths.SNS, true);
        return sns == null ? null : child(t, sns.id, source, true);
    }

    String ensureDir(Uri tree, String parentId, String name) throws Fail {
        Entry found = child(tree, parentId, name, true);
        if (found != null) return found.id;
        Uri made = create(tree, parentId, Document.MIME_TYPE_DIR, name);
        return DocumentsContract.getDocumentId(made);
    }

    // ---------------------------------------------------------------------------------------------------- whole small files

    /**
     * Writes bytes to sns/&lt;source&gt;/&lt;name&gt; (parts from FolderPaths.check): screentime replaces the file of that name,
     * every other folder gets a free name (never over a file already there). Returns the name written.
     */
    String put(Tree t, String[] parts, byte[] bytes) throws Fail {
        Entry dir = folderOf(t, parts[1], true);
        if (dir == null) throw new Fail("io");
        if (FolderPaths.overwrites(parts)) {
            replace(t, dir.id, parts[2], bytes);
            return parts[2];
        }
        Made made = freeTarget(t, dir.id, parts[2]);
        writeNew(made.uri, bytes);
        return made.name;
    }

    /** The whole of a small file, or null when it is not there; Fail("big") when it is over max bytes. */
    byte[] readSmall(Tree t, String[] parts, int max) throws Fail {
        Entry dir = folderOf(t, parts[1], false);
        Entry file = dir == null ? null : child(t, dir.id, parts[2], false);
        if (file == null) return null;
        if (file.size > max) throw new Fail("big");
        byte[] bytes = readPiece(DocumentsContract.buildDocumentUriUsingTree(t.uri, file.id), 0, max + 1);
        if (bytes.length > max) throw new Fail("big");
        return bytes;
    }

    // ---------------------------------------------------------------------------------------------------- writing

    /**
     * screentime: the same file again with nothing of the old content left. "wt" empties it; a provider that does not take
     * "wt" gets the old file deleted and a fresh one made. Made when it is not there yet.
     */
    void replace(Tree t, String dirId, String name, byte[] bytes) throws Fail {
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
    Made freeTarget(Tree t, String dirId, String name) throws Fail {
        for (int n = 1; n <= MAX_FREE_NAMES; n++) {
            String cand = FolderPaths.freeName(name, n);
            if (child(t, dirId, cand, false) == null && child(t, dirId, cand, true) == null) return new Made(create(t.uri, dirId, MIME_FILE, cand), cand);
        }
        throw new Fail("full");
    }

    Uri create(Uri tree, String parentId, String mime, String name) throws Fail {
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

    void remove(Uri uri) {
        try { DocumentsContract.deleteDocument(resolver(), uri); }
        catch (FileNotFoundException | RuntimeException e) { /* nothing more to do */ }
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
    void writeNew(Uri uri, byte[] bytes) throws Fail {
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

    // ---------------------------------------------------------------------------------------------------- reading

    Entry child(Tree t, String parentId, String name, boolean dir) throws Fail {
        return child(t.uri, parentId, name, dir);
    }

    Entry child(Uri tree, String parentId, String name, boolean dir) throws Fail {
        for (Entry e : children(tree, parentId)) if (e.dir == dir && name.equals(e.name)) return e;
        return null;
    }

    List<Entry> children(Tree t, String parentId) throws Fail {
        return children(t.uri, parentId);
    }

    List<Entry> children(Uri tree, String parentId) throws Fail {
        return query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId));
    }

    Entry describe(Uri tree, String docId) throws Fail {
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
    byte[] readPiece(Uri uri, long offset, int count) throws Fail {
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
}
