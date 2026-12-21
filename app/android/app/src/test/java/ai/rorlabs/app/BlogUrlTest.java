package ai.rorlabs.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Which blog feed address the app fetches (BlogUrl): Naver or Tistory RSS only, HTTPS only. Pure, no Android. */
public class BlogUrlTest {

    @Test
    public void check_takesNaverAndTistoryFeeds() {
        assertEquals("https://rss.blog.naver.com/my_blog-01.xml", BlogUrl.check("https://rss.blog.naver.com/my_blog-01.xml"));
        assertEquals("https://myblog.tistory.com/rss", BlogUrl.check("https://myblog.tistory.com/rss"));
        assertEquals("https://myblog.tistory.com/rss", BlogUrl.check("  https://myblog.tistory.com/rss\n"));
        String fifty = "a234567890a234567890a234567890a234567890a234567890";
        assertEquals("https://rss.blog.naver.com/" + fifty + ".xml", BlogUrl.check("https://rss.blog.naver.com/" + fifty + ".xml"));
    }

    @Test
    public void check_refusesEverythingElse() {
        String[] bad = {
            null, "", "   ",
            "http://rss.blog.naver.com/me.xml", "http://me.tistory.com/rss", "HTTPS://rss.blog.naver.com/me.xml",
            "https://blog.naver.com/me", "https://rss.blog.naver.com/me", "https://rss.blog.naver.com/.xml", "https://rss.blog.naver.com/me.xml/",
            "https://rss.blog.naver.com/a/me.xml", "https://rss.blog.naver.com/me.xml?x=1", "https://rss.blog.naver.com/me.xml#x",
            "https://rss.blog.naver.com:443/me.xml", "https://rss.blog.naver.com:8443/me.xml", "https://u:p@rss.blog.naver.com/me.xml",
            "https://u@me.tistory.com/rss", "https://me.tistory.com:443/rss", "https://me.tistory.com/rss/", "https://me.tistory.com/rss?x",
            "https://a.me.tistory.com/rss", "https://me.tistory.com.evil.example/rss", "https://evil.example/me.tistory.com/rss",
            "https://rss.blog.naver.com.evil.example/me.xml", "https://evil.example/rss.blog.naver.com/me.xml",
            "https://me.tistory.com/feed", "https://tistory.com/rss", "https://.tistory.com/rss", "https://m%65.tistory.com/rss",
            "https://rss.blog.naver.com/m e.xml", "https://rss.blog.naver.com/me.xml\u0000", "https://rss.blog.naver.com/한글.xml",
            "https://rss.blog.naver.com/a234567890a234567890a234567890a234567890a234567890b.xml",
            "javascript:alert(1)", "file:///sdcard/x.xml", "https://rss.blog.naver.com/me.xml\nhttps://evil.example/"
        };
        for (String u : bad) assertNull("accepted " + u, BlogUrl.check(u));
    }

    @Test
    public void redirect_onlyToTheSameHostOverHttps() {
        String base = "https://rss.blog.naver.com/me.xml";
        assertEquals("https://rss.blog.naver.com/other.xml", BlogUrl.redirect(base, "/other.xml"));
        assertEquals("https://rss.blog.naver.com/me.xml?x=1", BlogUrl.redirect(base, "https://rss.blog.naver.com/me.xml?x=1"));
        assertEquals("https://rss.blog.naver.com/me.xml", BlogUrl.redirect(base, "https://RSS.blog.naver.com/me.xml"));
        assertNull(BlogUrl.redirect(base, "http://rss.blog.naver.com/me.xml"));
        assertNull(BlogUrl.redirect(base, "https://evil.example/me.xml"));
        assertNull(BlogUrl.redirect(base, "//evil.example/me.xml"));
        assertNull(BlogUrl.redirect(base, "https://rss.blog.naver.com:8443/me.xml"));
        assertNull(BlogUrl.redirect(base, "https://u:p@rss.blog.naver.com/me.xml"));
        assertNull(BlogUrl.redirect(base, null));
        assertNull(BlogUrl.redirect(base, ""));
        assertNull(BlogUrl.redirect(base, "ht tp://x"));
    }

    @Test
    public void due_every30Days() {
        long day = 24L * 60 * 60 * 1000, now = 100L * day;
        assertTrue("never fetched", BlogUrl.due(0L, now));
        assertFalse(BlogUrl.due(now - 29 * day, now));
        assertTrue(BlogUrl.due(now - 30 * day, now));
        assertTrue("a clock set back is no reason to wait for months", BlogUrl.due(now + 5 * day, now));
    }

    @Test
    public void isFeed_onlyRssOrAtom() {
        assertTrue(BlogUrl.isFeed("<?xml version=\"1.0\"?><rss version=\"2.0\"><channel>"));
        assertTrue(BlogUrl.isFeed("\uFEFF<feed xmlns=\"http://www.w3.org/2005/Atom\">"));
        assertFalse(BlogUrl.isFeed("<!doctype html><html><body>not found</body></html>"));
        assertFalse(BlogUrl.isFeed(""));
        assertFalse(BlogUrl.isFeed(null));
    }

    @Test
    public void fileName_isTheDay() {
        assertEquals("sns/blog/2026-12-21.xml", BlogUrl.path("2026-12-21"));
        FolderPaths.check(BlogUrl.path("2026-12-21"));
    }
}
