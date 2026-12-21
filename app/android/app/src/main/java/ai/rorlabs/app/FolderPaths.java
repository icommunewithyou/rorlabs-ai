package ai.rorlabs.app;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Path rules of the person's rorlabs folder (RorFolderPlugin). Pure Java, no Android, so FolderPathsTest runs on the host.
 * Every path the page sends is relative to the rorlabs folder and has exactly the shape sns/&lt;source&gt;/&lt;file name&gt;,
 * with the source on the allow-list. Nothing else (the RORLabs records folder, .., absolute paths, deeper folders) is reachable.
 */
public final class FolderPaths {

    /** The rorlabs folder the person picks, or that we make inside the folder they pick. */
    public static final String ROOT = "rorlabs";
    public static final String SNS = "sns";
    /** rorlabs/sns/&lt;one of these&gt;/ — the same list as the web (ror-mind-ui.js SOURCES). */
    public static final List<String> SOURCES = Collections.unmodifiableList(Arrays.asList(
        "kakao", "whatsapp", "instagram", "facebook", "youtube", "tiktok", "blog", "screentime"
    ));
    /** The app writes the screentime files itself (one per month and phone) and keeps them current; every other folder holds originals. */
    public static final String SCREENTIME = "screentime";
    /** The month files' names: YYYY-MM.json (older, or written by the page) and the app's YYYY-MM-&lt;16-letter device id&gt;.json. */
    private static final Pattern MONTH_FILE = Pattern.compile("\\d{4}-\\d{2}(?:-[A-Za-z0-9]{16})?\\.json");
    /** Same cap as the web reader: a bigger file is not read. */
    public static final long MAX_READ = 64L * 1024 * 1024;
    /** One read hands over at most this much (one bridge message), so a 64 MB file is never one giant string. */
    public static final long CHUNK = 8L * 1024 * 1024;
    /** The app only writes small files (screen time, a shared-in original); bigger writes are refused before decoding. */
    public static final long MAX_WRITE = 8L * 1024 * 1024;
    /** Longest file name most file systems keep, in UTF-8 bytes. */
    public static final int MAX_NAME_BYTES = 255;

    private static final Pattern SKIP = Pattern.compile("^\\.|\\.crdownload$|\\.part$", Pattern.CASE_INSENSITIVE);

    private FolderPaths() {}

    /** "sns/&lt;source&gt;" for a source on the allow-list. */
    public static String sub(String source) {
        if (source == null || !SOURCES.contains(source)) throw new IllegalArgumentException("source");
        return SNS + "/" + source;
    }

    /** Splits sns/&lt;source&gt;/&lt;name&gt; into its three parts, or throws IllegalArgumentException. */
    public static String[] check(String path) {
        if (path == null || path.isEmpty() || path.indexOf('\\') >= 0 || path.startsWith("/")) throw new IllegalArgumentException("path");
        String[] parts = path.split("/", -1);
        if (parts.length != 3 || !SNS.equals(parts[0])) throw new IllegalArgumentException("path");
        sub(parts[1]);
        if (!validName(parts[2])) throw new IllegalArgumentException("path");
        return parts;
    }

    /**
     * A file name inside a source folder: not empty, not . or .., no separator and no control character, at most 255 UTF-8 bytes.
     * Names are taken literally: nothing is decoded or folded, so "%2e%2e" or two U+2024 (one-dot leaders) are just a file of that name.
     */
    public static boolean validName(String name) {
        if (name == null || name.isEmpty() || ".".equals(name) || "..".equals(name)) return false;
        if (name.getBytes(StandardCharsets.UTF_8).length > MAX_NAME_BYTES) return false;
        for (int i = 0; i < name.length(); i++) {
            char c = name.charAt(i);
            if (c == '/' || c == '\\' || c < 0x20 || c == 0x7f) return false;
        }
        return true;
    }

    public static boolean isRoot(String name) {
        return ROOT.equals(name);
    }

    /** Files a folder listing offers: like the web, no hidden files and no downloads still in progress. */
    public static boolean listable(String name) {
        return validName(name) && !SKIP.matcher(name).find();
    }

    public static boolean tooBig(long size) {
        return size > MAX_READ;
    }

    /**
     * The piece to read: {offset, count}. count is at most one CHUNK (len &lt;= 0 asks for a whole CHUNK) and stops at the end of
     * the file; 0 past the end. size &lt; 0 means the size is not known: a whole piece is asked for and the read stops at the end.
     */
    public static long[] range(long size, long offset, long len) {
        if (offset < 0) throw new IllegalArgumentException("offset");
        long want = len <= 0 ? CHUNK : Math.min(len, CHUNK);
        long count = size < 0 ? want : Math.max(0L, Math.min(want, size - offset));
        return new long[] { offset, count };
    }

    /** Whether a base64 text of this length decodes to more than MAX_WRITE bytes. */
    public static boolean writeTooBig(long base64Chars) {
        return base64Chars > (MAX_WRITE + 2) / 3 * 4;
    }

    /**
     * Whether a write to these parts (from check) replaces a file of the same name instead of taking a free name: only a month
     * file in screentime. Anything else there (a capture, a renamed copy) keeps the never-overwrite rule.
     */
    public static boolean overwrites(String[] parts) {
        return parts != null && parts.length == 3 && SCREENTIME.equals(parts[1]) && MONTH_FILE.matcher(parts[2]).matches();
    }

    /** The n-th candidate name, as the web makes it: "chat.txt", "chat (2).txt", "chat (3).txt", … */
    public static String freeName(String name, int n) {
        if (n <= 1) return name;
        int dot = name.lastIndexOf('.');
        return dot > 0 ? name.substring(0, dot) + " (" + n + ")" + name.substring(dot) : name + " (" + n + ")";
    }
}
