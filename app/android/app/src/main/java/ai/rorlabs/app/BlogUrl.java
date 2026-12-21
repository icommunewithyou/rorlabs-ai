package ai.rorlabs.app;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.regex.Pattern;

/**
 * The person's own blog feed, which the app (not the page: the site's CSP stays connect-src 'self') fetches every 30 days
 * into rorlabs/sns/blog/YYYY-MM-DD.xml. Only two shapes are taken, exactly:
 * https://rss.blog.naver.com/&lt;id&gt;.xml and https://&lt;id&gt;.tistory.com/rss, id = 1 to 50 of [A-Za-z0-9_-].
 * No other scheme, host, port, user info, path, query or fragment. Redirects are followed only to the same host over HTTPS.
 * Pure Java, so BlogUrlTest runs on the host.
 */
public final class BlogUrl {

    public static final long EVERY_MS = 30L * 24 * 60 * 60 * 1000;
    public static final int MAX_BYTES = 5 * 1024 * 1024;
    public static final int TIMEOUT_MS = 15_000;
    public static final int MAX_REDIRECTS = 3;
    private static final Pattern NAVER = Pattern.compile("https://rss\\.blog\\.naver\\.com/[A-Za-z0-9_-]{1,50}\\.xml");
    private static final Pattern TISTORY = Pattern.compile("https://[A-Za-z0-9_-]{1,50}\\.tistory\\.com/rss");
    private static final Pattern EDGE_SPACE = Pattern.compile("^[ \\t\\r\\n]+|[ \\t\\r\\n]+$");
    private static final Pattern FEED_HEAD = Pattern.compile("<rss[\\s>]|<feed[\\s>]", Pattern.CASE_INSENSITIVE);

    private BlogUrl() {}

    /** The address to keep (spaces around it removed), or null when it is not one of the two feed shapes. */
    public static String check(String url) {
        if (url == null) return null;
        String s = EDGE_SPACE.matcher(url).replaceAll("");
        return NAVER.matcher(s).matches() || TISTORY.matcher(s).matches() ? s : null;
    }

    /** Where a redirect from 'base' may go: the same host over HTTPS on the default port, else null. */
    public static String redirect(String base, String location) {
        if (location == null || location.trim().isEmpty()) return null;
        URI from, to;
        try {
            from = new URI(base);
            to = from.resolve(new URI(location.trim()));
        } catch (URISyntaxException | IllegalArgumentException e) {
            return null;
        }
        String host = from.getHost();
        if (host == null || !"https".equalsIgnoreCase(to.getScheme()) || to.getRawUserInfo() != null || to.getPort() != -1) return null;
        if (to.getHost() == null || !host.equalsIgnoreCase(to.getHost())) return null;
        String path = to.getRawPath() == null || to.getRawPath().isEmpty() ? "/" : to.getRawPath();
        return "https://" + host + path + (to.getRawQuery() == null ? "" : "?" + to.getRawQuery());
    }

    /** Whether the feed is due again: never fetched, 30 days since, or the clock went back. */
    public static boolean due(long lastAt, long now) {
        return lastAt <= 0 || lastAt > now || now - lastAt >= EVERY_MS;
    }

    /** Whether the start of a reply is an RSS or Atom feed (an error page is not saved). */
    public static boolean isFeed(String head) {
        return head != null && FEED_HEAD.matcher(head).find();
    }

    /** "sns/blog/YYYY-MM-DD.xml" (relative to the rorlabs folder). */
    public static String path(String day) {
        return FolderPaths.SNS + "/blog/" + day + ".xml";
    }
}
