package ai.rorlabs.app;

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
    /** The app writes the screentime files itself (one per month) and keeps them current; every other folder holds originals. */
    public static final String SCREENTIME = "screentime";
    /** Same cap as the web reader: a bigger file is not read. */
    public static final long MAX_READ = 64L * 1024 * 1024;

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

    /** A file name inside a source folder: not empty, not . or .., no separator and no control character. */
    public static boolean validName(String name) {
        if (name == null || name.isEmpty() || ".".equals(name) || "..".equals(name)) return false;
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

    /** Whether a write to these parts (from check) replaces a file of the same name instead of taking a free name. */
    public static boolean overwrites(String[] parts) {
        return parts != null && parts.length == 3 && SCREENTIME.equals(parts[1]);
    }

    /** The n-th candidate name, as the web makes it: "chat.txt", "chat (2).txt", "chat (3).txt", … */
    public static String freeName(String name, int n) {
        if (n <= 1) return name;
        int dot = name.lastIndexOf('.');
        return dot > 0 ? name.substring(0, dot) + " (" + n + ")" + name.substring(dot) : name + " (" + n + ")";
    }
}
