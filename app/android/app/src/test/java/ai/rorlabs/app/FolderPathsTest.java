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
}
