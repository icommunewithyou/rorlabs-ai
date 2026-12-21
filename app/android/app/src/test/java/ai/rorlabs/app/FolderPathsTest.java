package ai.rorlabs.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.junit.Test;

/** The path rules of the rorlabs folder (RorFolderPlugin): pure, no Android. */
public class FolderPathsTest {

    @Test
    public void sub_mapsEverySourceOnTheAllowList() {
        String[] all = { "kakao", "whatsapp", "instagram", "facebook", "youtube", "tiktok", "blog", "screentime" };
        assertEquals(all.length, FolderPaths.SOURCES.size());
        for (String s : all) assertEquals("sns/" + s, FolderPaths.sub(s));
    }

    @Test
    public void sub_rejectsSourcesOffTheList() {
        String[] bad = { null, "", "Kakao", "line", "..", "kakao/..", "sns", "RORLabs records" };
        for (String s : bad) {
            try { FolderPaths.sub(s); fail("accepted " + s); } catch (IllegalArgumentException expected) { /* ok */ }
        }
    }

    @Test
    public void check_acceptsAFileInASourceFolder() {
        assertArrayEquals(new String[] { "sns", "kakao", "x.txt" }, FolderPaths.check("sns/kakao/x.txt"));
        assertArrayEquals(new String[] { "sns", "screentime", "2026-12.json" }, FolderPaths.check("sns/screentime/2026-12.json"));
        assertArrayEquals(new String[] { "sns", "kakao", "KakaoTalk_Chats 2026 (2).txt" }, FolderPaths.check("sns/kakao/KakaoTalk_Chats 2026 (2).txt"));
    }

    @Test
    public void check_rejectsDotDotAbsoluteEmptyAndBackslash() {
        String[] bad = {
            null, "", "/sns/kakao/x.txt", "sns/kakao/../x.txt", "sns/../kakao/x.txt", "../sns/kakao/x.txt", "sns/kakao/..",
            "sns/kakao/.", "sns//x.txt", "sns/kakao//x.txt", "sns/kakao/", "sns\\kakao\\x.txt", "sns/kakao/a\\b.txt",
            "C:/sns/kakao/x.txt", "sns/line/x.txt", "sns/kakao", "sns/kakao/a/b.txt", "RORLabs records/x.txt",
            "records/kakao/x.txt", "sns/kakao/x\u0000.txt"
        };
        for (String p : bad) {
            try { FolderPaths.check(p); fail("accepted " + p); } catch (IllegalArgumentException expected) { /* ok */ }
        }
    }

    @Test
    public void check_takesNamesLiterallyWithoutDecodingOrFolding() {
        assertEquals("%2e%2e", FolderPaths.check("sns/kakao/%2e%2e")[2]);
        assertEquals("a:b.txt", FolderPaths.check("sns/kakao/a:b.txt")[2]);
        assertEquals("x.txt ", FolderPaths.check("sns/kakao/x.txt ")[2]);
        assertEquals("\u2024\u2024", FolderPaths.check("sns/kakao/\u2024\u2024")[2]);
        String[] bad = { "sns/%2e%2e/x.txt", "sns/kakao%2fx/y.txt", "sns/\u2024\u2024/x.txt", "sns:/kakao/x.txt" };
        for (String p : bad) {
            try { FolderPaths.check(p); fail("accepted " + p); } catch (IllegalArgumentException expected) { /* ok */ }
        }
    }

    @Test
    public void check_capsNamesAt255Utf8Bytes() {
        assertEquals(255, FolderPaths.check("sns/kakao/" + repeat("a", 255))[2].length());
        assertEquals(85, FolderPaths.check("sns/kakao/" + repeat("\uac00", 85))[2].length());
        String[] bad = { "sns/kakao/" + repeat("a", 256), "sns/kakao/" + repeat("\uac00", 86) };
        for (String p : bad) {
            try { FolderPaths.check(p); fail("accepted a long name"); } catch (IllegalArgumentException expected) { /* ok */ }
        }
        assertFalse(FolderPaths.listable(repeat("a", 256)));
    }

    @Test
    public void range_readsAtMostOneChunkAndStopsAtTheEnd() {
        long mb = 1024L * 1024;
        assertEquals(8 * mb, FolderPaths.CHUNK);
        assertArrayEquals(new long[] { 0, 8 * mb }, FolderPaths.range(20 * mb, 0, 0));
        assertArrayEquals(new long[] { 0, 8 * mb }, FolderPaths.range(20 * mb, 0, 100 * mb));
        assertArrayEquals(new long[] { 8 * mb, 1000 }, FolderPaths.range(20 * mb, 8 * mb, 1000));
        assertArrayEquals(new long[] { 16 * mb, 4 * mb }, FolderPaths.range(20 * mb, 16 * mb, 8 * mb));
        assertArrayEquals(new long[] { 20 * mb, 0 }, FolderPaths.range(20 * mb, 20 * mb, 8 * mb));
        assertArrayEquals(new long[] { 25 * mb, 0 }, FolderPaths.range(20 * mb, 25 * mb, 8 * mb));
        assertArrayEquals(new long[] { 3, 8 * mb }, FolderPaths.range(-1, 3, 0));
        try { FolderPaths.range(20 * mb, -1, 0); fail("negative offset"); } catch (IllegalArgumentException expected) { /* ok */ }
    }

    @Test
    public void writeTooBig_isOver8MegabytesOfBytes() {
        assertEquals(8L * 1024 * 1024, FolderPaths.MAX_WRITE);
        assertFalse(FolderPaths.writeTooBig(11184812));   // base64 of exactly 8 MB
        assertTrue(FolderPaths.writeTooBig(11184813));
        assertFalse(FolderPaths.writeTooBig(0));
    }

    private static String repeat(String s, int n) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < n; i++) b.append(s);
        return b.toString();
    }

    @Test
    public void rootName_isRorlabs() {
        assertTrue(FolderPaths.isRoot("rorlabs"));
        assertFalse(FolderPaths.isRoot("Documents"));
        assertFalse(FolderPaths.isRoot(null));
    }

    @Test
    public void listable_skipsHiddenAndUnfinishedDownloads() {
        assertTrue(FolderPaths.listable("chat.txt"));
        assertFalse(FolderPaths.listable(".nomedia"));
        assertFalse(FolderPaths.listable("export.zip.crdownload"));
        assertFalse(FolderPaths.listable("export.zip.PART"));
        assertFalse(FolderPaths.listable("a/b"));
        assertFalse(FolderPaths.listable(""));
        assertFalse(FolderPaths.listable(null));
    }

    @Test
    public void tooBig_isOver64MegabytesLikeTheWeb() {
        assertEquals(64L * 1024 * 1024, FolderPaths.MAX_READ);
        assertFalse(FolderPaths.tooBig(64L * 1024 * 1024));
        assertTrue(FolderPaths.tooBig(64L * 1024 * 1024 + 1));
    }

    @Test
    public void onlyScreentimeIsOverwritten() {
        assertTrue(FolderPaths.overwrites(FolderPaths.check("sns/screentime/2026-12.json")));
        assertFalse(FolderPaths.overwrites(FolderPaths.check("sns/kakao/chat.txt")));
    }

    @Test
    public void freeName_numbersBeforeTheExtensionLikeTheWeb() {
        assertEquals("chat.txt", FolderPaths.freeName("chat.txt", 1));
        assertEquals("chat (2).txt", FolderPaths.freeName("chat.txt", 2));
        assertEquals("export.tar (3).gz", FolderPaths.freeName("export.tar.gz", 3));
        assertEquals("README (2)", FolderPaths.freeName("README", 2));
        assertEquals(".hidden (2)", FolderPaths.freeName(".hidden", 2));
    }

    /** Only the month files' own names are overwritten in screentime; any other file there keeps the never-overwrite rule. */
    @Test
    public void overwrites_onlyMonthFileNamesInScreentime() {
        assertTrue(FolderPaths.overwrites(FolderPaths.check("sns/screentime/2026-12.json")));
        assertTrue(FolderPaths.overwrites(FolderPaths.check("sns/screentime/2026-12-Ab3dEf7hIj0lMn9p.json")));
        String[] keep = { "sns/screentime/screentime-2026-12.json", "sns/screentime/2026-12-phone.json", "sns/screentime/2026-12-Ab3dEf7hIj0lMn9p.json.bak",
            "sns/screentime/2026-1.json", "sns/screentime/capture.png", "sns/kakao/2026-12.json" };
        for (String p : keep) assertFalse(p, FolderPaths.overwrites(FolderPaths.check(p)));
    }
}
