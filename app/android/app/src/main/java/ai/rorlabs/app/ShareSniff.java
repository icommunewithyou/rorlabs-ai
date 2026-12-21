package ai.rorlabs.app;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Which rorlabs/sns/&lt;source&gt; folder a file shared to the app belongs in. Pure Java, so ShareSniffTest runs on the host.
 * The rules are the page's, line for line: detect() is RORMindParse.detect (배포/site/assets/ror-mind-parse.js) with no
 * folder hint, and detectZip() is RORMindParse.zipPlan (ror-mind-parse2.js) read from entry names only. Both sides run
 * the same case list (detect-cases.json), so a change on one side without the other fails a test.
 * JavaScript's \s is wider than Java's, so every \s below stands for JS_SPACE; \d and \w are ASCII on both sides, and
 * $ is written \z (the end of the text, as in JavaScript without the m flag).
 */
public final class ShareSniff {

    /** The page reads this many bytes for detection, decoded as UTF-8 (ror-mind-ui.js HEAD_BYTES). */
    public static final int HEAD_BYTES = 2048;
    /** …and looks at this many characters of the text (ror-mind-parse.js DETECT_HEAD). */
    private static final int HEAD_CHARS = 2048;
    /** zipPlan skips entries bigger than this (ror-mind-parse2.js MAX_ENTRY). */
    private static final long MAX_ENTRY = 64L << 20;
    /** A file name may grow by " (50)" (FolderPaths.freeName) and still fit 255 UTF-8 bytes. */
    private static final int MAX_SAVED_NAME_BYTES = 240;
    private static final String FALLBACK_NAME = "shared";

    private static final String JS_SPACE = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]";

    private static final Pattern KAKAO_HEAD = js("^(.+?) 님과 카카오톡 대화\\z", 0);
    private static final Pattern KAKAO_HEAD_GROUP = js("^(.+) 카카오톡 대화\\z", 0);
    private static final Pattern WA_ANDROID = js("^(\\d{4})\\. (\\d{1,2})\\. (\\d{1,2})\\. (?:(오전|오후) )?(\\d{1,2}):(\\d{2}) - (.*)\\z", 0);
    private static final Pattern WA_IOS = js("^\\[(\\d{4})\\. (\\d{1,2})\\. (\\d{1,2})\\. (?:(오전|오후) )?(\\d{1,2}):(\\d{2})(?::\\d{2})?\\] (.*)\\z", 0);
    private static final Pattern LEADING_MARKS = js("^[\\u200E\\u200F]+", 0);
    private static final Pattern LINE_BREAK = Pattern.compile("\\r?\\n");

    private static final Pattern META_INBOX_NAME = js("(?:^|[\\\\/])messages[\\\\/](?:inbox|e2ee_cutover|archived_threads)[\\\\/][^\\\\/]+[\\\\/]message_\\d+\\.json\\z", Pattern.CASE_INSENSITIVE);
    private static final Pattern TIKTOK_NAME = js("(?:^|[\\\\/])user_data(?:_tiktok)?\\.json\\z", Pattern.CASE_INSENSITIVE);
    private static final Pattern WATCH_NAME = js("(?:^|[\\\\/])(?:watch-history|시청 기록)\\.(?:json|html)\\z", Pattern.CASE_INSENSITIVE);
    private static final Pattern USAGE_NAME = js("(?:^|[\\\\/])screentime[\\\\/]\\d{4}-\\d{2}(?:-[A-Za-z0-9]{16})?\\.json\\z", Pattern.CASE_INSENSITIVE);
    private static final Pattern FEED_HEAD = js("<rss[\\s>]|<feed[\\s>]", Pattern.CASE_INSENSITIVE);
    private static final Pattern THREADS_HEAD = js("\"text_post_app_\\w+\"\\s*:", 0);
    private static final Pattern META_HEAD = js("\"(?:sender_name|participants)\"\\s*:", 0);
    private static final Pattern TIKTOK_HEAD = js("\"(?:Video Browsing History|Direct Messages?|ProfileMap|Profile Information|Your Activity|Watch History|CommentsList)\"\\s*:", 0);
    private static final Pattern YOUTUBE_HEAD = js("\"header\"\\s*:\\s*\"YouTube|\"products\"\\s*:\\s*\\[\\s*\"YouTube|(?:Comment|Live Chat) Create Timestamp|<title>[^<]*YouTube", Pattern.CASE_INSENSITIVE);
    private static final Pattern USAGE_HEAD = js("\"days\"\\s*:\\s*\\{\\s*\"\\d{4}-\\d{2}-\\d{2}\"", 0);

    private static final Pattern Z_META_THREAD = js("(?:^|/)messages/(?:inbox|e2ee_cutover|archived_threads)/[^/]+/message_\\d+\\.json\\z", 0);
    private static final Pattern Z_THREADS = js("(?:^|/)threads/[^/]*(?:threads|posts|replies)[^/]*\\.json\\z", 0);
    private static final Pattern Z_TIKTOK = js("(?:^|/)user_data(?:_tiktok)?\\.json\\z", 0);
    private static final Pattern Z_WATCH = js("(?:^|/)(?:watch-history|시청 기록)\\.(?:json|html)\\z", 0);
    private static final Pattern Z_YT_PATH = js("youtube|유튜브", 0);
    private static final Pattern Z_YT_FILE = js("(?:^|/)(?:my-comments|comments?|댓글|my-live-chat-messages|live chats?|실시간 채팅)(?:\\s*\\(\\d+\\))?\\.(?:html|csv)\\z", 0);
    private static final Pattern Z_USAGE = js("(?:^|/)screentime/\\d{4}-\\d{2}(?:-[A-Za-z0-9]{16})?\\.json\\z", 0);
    private static final Pattern Z_CHAT_TEXT = js("^[^/]+\\.txt\\z|(?:^|/)(?:_chat\\.txt|[^/]*kakaotalk[^/]*\\.txt)\\z", 0);

    /** Characters the web's write() turns into '_' (ror-mind-ui.js), plus control characters FolderPaths refuses. */
    private static final Pattern UNSAFE_NAME = Pattern.compile("[\\\\/:*?\"<>|\\x00-\\x1f\\x7f]");

    private ShareSniff() {}

    private static Pattern js(String re, int flags) {
        return Pattern.compile(re.replace("\\s", JS_SPACE), flags);
    }

    private static boolean find(Pattern p, String s) {
        return p.matcher(s).find();
    }

    private static String stripBom(String s) {
        return s.startsWith("\uFEFF") ? s.substring(1) : s;
    }

    // ------------------------------------------------------------------------------------------ one file

    /** The first n bytes of a file as the page sees them: UTF-8, a broken sequence becomes U+FFFD. */
    public static String headText(byte[] bytes, int n) {
        return new String(bytes, 0, Math.max(0, Math.min(n, bytes.length)), StandardCharsets.UTF_8);
    }

    /** File name (a path is fine) + the start of the file → kakao, whatsapp, … or null. RORMindParse.detect(name, head). */
    public static String detect(String name, String head) {
        String n = name == null ? "" : name.toLowerCase(Locale.ROOT);
        String h = stripBom(head == null ? "" : head);
        if (h.length() > HEAD_CHARS) h = h.substring(0, HEAD_CHARS);
        String byText = detectText(stripBom(h));
        if (byText != null) return byText;
        if (n.contains("whatsapp") || n.contains("왓츠앱")) return "whatsapp";
        if (n.contains("kakao") || n.contains("카카오톡")) return "kakao";
        if (find(META_INBOX_NAME, n)) return metaSource(n);
        if (find(TIKTOK_NAME, n)) return "tiktok";
        if (find(WATCH_NAME, n)) return "youtube";
        if (find(USAGE_NAME, n)) return "screentime";
        return detectHead(n, h);
    }

    private static String detectText(String h) {
        String[] lines = LINE_BREAK.split(h, -1);
        for (String line : lines) {
            if (find(KAKAO_HEAD, line) || find(KAKAO_HEAD_GROUP, line)) return "kakao";
        }
        for (String line : lines) {
            String l = LEADING_MARKS.matcher(line).replaceFirst("");
            if (find(WA_ANDROID, l) || find(WA_IOS, l)) return "whatsapp";
        }
        return null;
    }

    /** Which Meta service: the path says, else Instagram (a share has no folder to hint). */
    private static String metaSource(String n) {
        if (n.contains("facebook") || n.contains("messenger")) return "facebook";
        return "instagram";
    }

    private static String detectHead(String n, String h) {
        if (find(FEED_HEAD, h)) return "blog";
        if (find(USAGE_HEAD, h)) return "screentime";
        if (find(THREADS_HEAD, h)) return "instagram";
        if (find(META_HEAD, h)) return metaSource(n);
        if (find(TIKTOK_HEAD, h)) return "tiktok";
        if (find(YOUTUBE_HEAD, h)) return "youtube";
        return null;
    }

    // ------------------------------------------------------------------------------------------ a ZIP

    /** A ZIP by its name, or by the local file header "PK\3\4" at the start. */
    public static boolean isZip(String name, byte[] head, int n) {
        if (name != null && name.toLowerCase(Locale.ROOT).endsWith(".zip")) return true;
        return n >= 4 && head.length >= 4 && head[0] == 'P' && head[1] == 'K' && head[2] == 3 && head[3] == 4;
    }

    /**
     * The source of a shared ZIP from its entry names (and sizes; -1 when not known), without reading what is inside, by
     * the page's own routing (ror-mind-ui.js zipSource): the first entry zipPlan gives a source; else the first chat text
     * whose own name, or else the ZIP's name, says it. Media and unknown entries never count. null: nothing the page reads.
     */
    public static String detectZip(String zipName, List<String> names, List<Long> sizes) {
        String meta = zipMeta(zipName, names);
        List<String> texts = new ArrayList<>();
        for (int i = 0; i < names.size(); i++) {
            String n = names.get(i) == null ? "" : names.get(i).toLowerCase(Locale.ROOT);
            String[] kind = entryKind(n, meta);
            if (kind == null) continue;
            Long size = i < sizes.size() ? sizes.get(i) : null;
            if (size != null && size > MAX_ENTRY) continue;
            if (kind[0] != null) return kind[0];
            if ("text".equals(kind[1])) texts.add(names.get(i));
        }
        String zipHint = detect(zipName, "");
        for (String t : texts) {
            String s = detect(t, "");
            if (s != null) return s;
            if (zipHint != null) return zipHint;
        }
        return null;
    }

    private static String zipMeta(String zipName, List<String> names) {
        String base = (zipName == null ? "" : zipName.toLowerCase(Locale.ROOT)).replaceFirst("^.*[\\\\/]", "");
        if (base.startsWith("facebook")) return "facebook";
        if (base.startsWith("instagram")) return "instagram";
        for (String name : names) {
            String n = name == null ? "" : name.toLowerCase(Locale.ROOT);
            if (n.startsWith("your_facebook_activity/")) return "facebook";
            if (n.startsWith("your_instagram_activity/")) return "instagram";
        }
        return null;
    }

    /** {source or null, kind} for an entry zipPlan picks, or null. */
    private static String[] entryKind(String n, String meta) {
        if (find(Z_META_THREAD, n)) return new String[] { meta, "whole" };
        if (find(Z_THREADS, n)) return new String[] { "instagram", "whole" };
        if (find(Z_TIKTOK, n)) return new String[] { "tiktok", "whole" };
        if (find(Z_WATCH, n) || (find(Z_YT_PATH, n) && find(Z_YT_FILE, n))) return new String[] { "youtube", "whole" };
        if (find(Z_USAGE, n)) return new String[] { "screentime", "usage" };
        if (find(Z_CHAT_TEXT, n)) return new String[] { null, "text" };
        return null;
    }

    // ------------------------------------------------------------------------------------------ the saved name

    /**
     * The name to save a shared file under: cleaned like the web's write(), never hidden or half-downloaded-looking (the
     * page's folder scan skips those), ".zip" on a ZIP, an extension from the type when the name has none, and short
     * enough for a " (n)" free-name suffix.
     */
    public static String fileName(String display, boolean zip, String mime) {
        String n = UNSAFE_NAME.matcher(display == null ? "" : display).replaceAll("_");
        String ext = zip ? ".zip" : extFor(mime);
        if (n.isEmpty() || ".".equals(n) || "..".equals(n)) n = FALLBACK_NAME;
        if (n.startsWith(".")) n = "_" + n.substring(1);
        if (zip && !n.toLowerCase(Locale.ROOT).endsWith(".zip")) n += ".zip";
        else if (!zip && n.lastIndexOf('.') < 0) n += ext;
        n = shorten(n);
        return FolderPaths.listable(n) ? n : n + (ext.isEmpty() ? "_" : ext);   // e.g. "a.part": the folder scan skips those
    }

    private static String extFor(String mime) {
        String m = mime == null ? "" : mime.toLowerCase(Locale.ROOT);
        int semi = m.indexOf(';');
        if (semi >= 0) m = m.substring(0, semi);
        switch (m.trim()) {
            case "text/plain": return ".txt";
            case "application/json": return ".json";
            case "text/xml":
            case "application/xml": return ".xml";
            case "text/html": return ".html";
            case "text/csv": return ".csv";
            case "application/zip": return ".zip";
            default: return "";
        }
    }

    /** Cuts the part before the extension, whole characters at a time, until the name fits. */
    private static String shorten(String n) {
        if (n.getBytes(StandardCharsets.UTF_8).length <= MAX_SAVED_NAME_BYTES) return n;
        int dot = n.lastIndexOf('.');
        String ext = dot > 0 && n.length() - dot <= 10 ? n.substring(dot) : "";
        String base = ext.isEmpty() ? n : n.substring(0, dot);
        int budget = MAX_SAVED_NAME_BYTES - ext.getBytes(StandardCharsets.UTF_8).length;
        StringBuilder out = new StringBuilder();
        int used = 0;
        for (int i = 0; i < base.length(); ) {
            int cp = base.codePointAt(i);
            int len = new String(Character.toChars(cp)).getBytes(StandardCharsets.UTF_8).length;
            if (used + len > budget) break;
            out.appendCodePoint(cp);
            used += len;
            i += Character.charCount(cp);
        }
        return out + ext;
    }
}
