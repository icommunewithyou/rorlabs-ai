package ai.rorlabs.app;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;
import android.content.pm.ProviderInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;

import androidx.core.content.IntentCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.PluginHandle;

import java.io.FileInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.BooleanSupplier;

/**
 * 마음·관계 SNS — an export shared to the app from another app (KakaoTalk 내보내기, WhatsApp Export chat, a downloaded
 * ZIP or JSON): ACTION_SEND / ACTION_SEND_MULTIPLE reach MainActivity, which hands them here, both on a cold start
 * (BridgeActivity.load passes the launch intent to onNewIntent) and while running (singleTask → onNewIntent).
 * The files go to RorFolderPlugin.receive, which saves them off the main thread and tells the page. The helpers below
 * (called on that thread) say whether a shared address may be read at all, what the sharing app says about it, and
 * which service a shared ZIP is from, by its entry names alone. No names or content are logged.
 */
final class ShareReceiver {

    /** At most this many files from one share (a chat export with its photos can be hundreds). */
    static final int MAX_FILES = 50;
    private static final String PLUGIN = "RorFolder";
    /** Listing a shared ZIP's names takes at most this long; past it the ZIP counts as unknown. */
    private static final long ZIP_DEADLINE_MS = 3000;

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

    /**
     * The shared documents, without repeats. The clip data first: it is what the system grants read access through. Only
     * when it holds no address, EXTRA_STREAM (one, or a list for SEND_MULTIPLE).
     */
    private static List<Uri> streams(Intent intent) {
        Set<Uri> out = new LinkedHashSet<>();
        try {
            ClipData clip = intent.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri u = clip.getItemAt(i).getUri();
                    if (u != null) out.add(u);
                }
            }
            if (out.isEmpty() && Intent.ACTION_SEND.equals(intent.getAction())) {
                Uri one = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (one != null) out.add(one);
            } else if (out.isEmpty()) {
                List<Uri> many = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (many != null) for (Uri u : many) if (u != null) out.add(u);
            }
        } catch (RuntimeException e) {
            // a malformed extra from the sharing app: take what was read
        }
        List<Uri> list = new ArrayList<>(out);
        return list.size() > MAX_FILES ? new ArrayList<>(list.subList(0, MAX_FILES)) : list;
    }

    // ------------------------------------------------------------------------------------------ a shared document

    /** What the sharing app says about a shared document: display name (or null), size (-1: not said), type (or null). */
    static final class SharedFile {
        final String name;
        final long size;
        final String mime;
        SharedFile(String name, long size, String mime) { this.name = name; this.size = size; this.mime = mime; }
    }

    /** A shared stream went past FolderPaths.MAX_READ. */
    static final class TooBig extends IOException {
        TooBig() { super("big"); }
    }

    /**
     * Only a single document from another app: never a file:// path, never this app's own provider (its private files),
     * never a tree URI, and nothing inside a folder this app holds a lasting grant on (the rorlabs folder and the like).
     */
    static boolean fromAnotherApp(Context ctx, Uri uri) {
        if (uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) return false;
        String authority = uri.getAuthority();
        String own = ctx.getPackageName();
        if (authority == null || authority.isEmpty() || authority.startsWith(own)) return false;
        String path = uri.getPath();
        try {
            if (DocumentsContract.isTreeUri(uri) || (path != null && path.startsWith("/tree/"))) return false;
            if (insideGrantedFolder(ctx, uri, authority)) return false;
            ProviderInfo p = ctx.getPackageManager().resolveContentProvider(authority, 0);
            return p == null || !own.equals(p.packageName);
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** Whether the URI is, or names a document under, a URI this app holds a persisted permission on. */
    private static boolean insideGrantedFolder(Context ctx, Uri uri, String authority) {
        String docId = null;
        try { if (DocumentsContract.isDocumentUri(ctx, uri)) docId = DocumentsContract.getDocumentId(uri); }
        catch (RuntimeException e) { docId = null; }
        for (UriPermission perm : ctx.getContentResolver().getPersistedUriPermissions()) {
            Uri held = perm.getUri();
            if (held.equals(uri) || uri.toString().startsWith(held.toString())) return true;
            if (docId == null || !authority.equals(held.getAuthority())) continue;
            String top;
            try { top = DocumentsContract.isTreeUri(held) ? DocumentsContract.getTreeDocumentId(held) : DocumentsContract.getDocumentId(held); }
            catch (RuntimeException e) { continue; }
            if (docId.equals(top) || docId.startsWith(top.endsWith(":") || top.endsWith("/") ? top : top + "/")) return true;
        }
        return false;
    }

    static SharedFile describe(ContentResolver cr, Uri uri, String type) {
        String name = null;
        long size = -1L;
        try (Cursor c = cr.query(uri, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                if (!c.isNull(0)) name = c.getString(0);
                if (!c.isNull(1)) size = c.getLong(1);
            }
        } catch (RuntimeException e) {
            // the provider does not say: the head decides, the copy counts the size
        }
        String mime = null;
        try { mime = cr.getType(uri); } catch (RuntimeException e) { /* not known */ }
        return new SharedFile(name, size, mime != null ? mime : type);
    }

    /**
     * The source of a shared ZIP from its entry names only (ZipNames, then ShareSniff.detectZip); null when not an export.
     * Nothing is inflated: the central directory when the file can be read at any position, else the local headers with
     * each entry's compressed bytes skipped (64 MB of them at most). A scan longer than ZIP_DEADLINE_MS is given up.
     */
    static String zipSource(ContentResolver cr, Uri uri, String name) throws TooBig {
        long until = System.nanoTime() + ZIP_DEADLINE_MS * 1_000_000L;
        BooleanSupplier late = () -> System.nanoTime() > until;
        ZipNames.Result r = null;
        try (ParcelFileDescriptor pfd = cr.openFileDescriptor(uri, "r")) {
            if (pfd != null) r = centralNames(pfd, late);
        } catch (TooBig e) {
            throw e;
        } catch (IOException | SecurityException | IllegalArgumentException | UnsupportedOperationException e) {
            r = null;   // a pipe or a provider without descriptors: read the local headers instead
        }
        if (r == null) {
            try (InputStream raw = cr.openInputStream(uri)) {
                if (raw == null) return null;
                r = ZipNames.local(new Capped(raw), late);
            } catch (TooBig e) {
                throw e;
            } catch (IOException | SecurityException | IllegalArgumentException e) {
                return null;
            }
        }
        if ("big".equals(r.refused)) throw new TooBig();
        if (r.refused != null) return null;
        return ShareSniff.detectZip(name, r.names, r.sizes);
    }

    /** ZipNames.central over a file descriptor that can seek; null when it cannot (a pipe). */
    private static ZipNames.Result centralNames(ParcelFileDescriptor pfd, BooleanSupplier late) throws IOException {
        FileInputStream in = new FileInputStream(pfd.getFileDescriptor());   // pfd owns the descriptor and closes it
        FileChannel ch = in.getChannel();
        long size;
        try { size = ch.size(); } catch (IOException e) { return null; }
        if (size <= 0) return null;
        if (FolderPaths.tooBig(size)) throw new TooBig();
        ZipNames.Source src = new ZipNames.Source() {
            @Override public long size() { return size; }
            @Override public int read(long pos, byte[] buf, int off, int len) throws IOException {
                return ch.read(ByteBuffer.wrap(buf, off, len), pos);
            }
        };
        return ZipNames.central(src, late);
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
}
