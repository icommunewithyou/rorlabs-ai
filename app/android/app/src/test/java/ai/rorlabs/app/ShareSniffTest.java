package ai.rorlabs.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Which rorlabs/sns folder a shared file goes to. The cases come from detect-cases.json, a byte-identical copy of
 * 배포/tools/test/fixtures/mind/detect-cases.json that the web test (mind-share.test.js) runs through RORMindParse.detect
 * and zipPlan, so both sides follow one list.
 */
public class ShareSniffTest {

    private static final List<String> SOURCES = Arrays.asList("kakao", "whatsapp", "instagram", "facebook", "youtube", "tiktok", "blog", "screentime");

    @Test
    public void detect_followsTheSharedCaseList() throws IOException {
        int n = 0;
        for (Map<String, Object> c : cases()) {
            if (c.containsKey("entries")) continue;
            String name = (String) c.get("name"), head = (String) c.get("head");
            assertEquals(name, c.get("expected"), ShareSniff.detect(name, head));
            n++;
        }
        assertTrue(n >= 20);
    }

    @Test
    @SuppressWarnings("unchecked")
    public void detectZip_followsTheSharedCaseList() throws IOException {
        int n = 0;
        for (Map<String, Object> c : cases()) {
            if (!c.containsKey("entries")) continue;
            List<String> names = new ArrayList<>();
            List<Long> sizes = new ArrayList<>();
            for (Object o : (List<Object>) c.get("entries")) {
                Map<String, Object> e = (Map<String, Object>) o;
                names.add((String) e.get("name"));
                sizes.add(((Number) e.get("size")).longValue());
            }
            assertEquals(c.get("name") + " " + names, c.get("expected"), ShareSniff.detectZip((String) c.get("name"), names, sizes));
            n++;
        }
        assertTrue(n >= 8);
    }

    @Test
    public void theCaseListHasEverySourceAndUnknownFiles() throws IOException {
        Set<Object> seen = new HashSet<>();
        for (Map<String, Object> c : cases()) if (!c.containsKey("entries")) seen.add(c.get("expected"));
        for (String s : SOURCES) assertTrue(s, seen.contains(s));
        assertTrue(seen.contains(null));
    }

    @Test
    public void detect_isNullForNothing() {
        assertNull(ShareSniff.detect(null, null));
        assertNull(ShareSniff.detect("", ""));
    }

    @Test
    public void detect_seesOnlyTheFirst2048Characters() {
        char[] pad = new char[2048];
        Arrays.fill(pad, ' ');
        assertNull(ShareSniff.detect("x.json", new String(pad) + "\"sender_name\": 1"));
        assertEquals("instagram", ShareSniff.detect("x.json", new String(pad, 0, 2000) + "\"sender_name\": 1"));
    }

    @Test
    public void detect_takesJavaScriptWhitespaceInJsonHeads() {
        assertEquals("instagram", ShareSniff.detect("x.json", "{\"participants\"\u00a0:"));
        assertEquals("instagram", ShareSniff.detect("x.json", "{\"participants\"\u3000:"));
    }

    @Test
    public void head_decodesTheFirstBytesAsUtf8EvenWhenCutInTheMiddleOfACharacter() {
        byte[] b = "스터디방 님과 카카오톡 대화\n2026".getBytes(StandardCharsets.UTF_8);
        assertEquals("kakao", ShareSniff.detect("a.txt", ShareSniff.headText(b, b.length)));
        byte[] cut = Arrays.copyOf("가나".getBytes(StandardCharsets.UTF_8), 4);   // 가 + the first byte of 나
        assertTrue(ShareSniff.headText(cut, cut.length).startsWith("가"));
        assertEquals("", ShareSniff.headText(cut, 0));
    }

    @Test
    public void isZip_byNameOrByTheLocalHeaderMagic() {
        byte[] pk = { 'P', 'K', 3, 4, 0 };
        assertTrue(ShareSniff.isZip("export.ZIP", new byte[0], 0));
        assertTrue(ShareSniff.isZip("export", pk, pk.length));
        assertTrue(ShareSniff.isZip(null, pk, 4));
        assertFalse(ShareSniff.isZip("chat.txt", pk, 3));
        assertFalse(ShareSniff.isZip("chat.txt", "PK no".getBytes(StandardCharsets.US_ASCII), 5));
    }

    @Test
    public void fileName_keepsAnOrdinaryName() {
        assertEquals("KakaoTalkChats.txt", ShareSniff.fileName("KakaoTalkChats.txt", false, "text/plain"));
        assertEquals("WhatsApp Chat - 이바다.zip", ShareSniff.fileName("WhatsApp Chat - 이바다.zip", true, "application/zip"));
    }

    @Test
    public void fileName_cleansLikeTheWebAndAlwaysGivesAListableName() {
        assertEquals("a_b_c_.txt", ShareSniff.fileName("a/b\\c:.txt", false, null));
        assertEquals("x_y.txt", ShareSniff.fileName("x\u0000y.txt", false, null));
        assertEquals("shared.txt", ShareSniff.fileName(null, false, "text/plain"));
        assertEquals("shared.json", ShareSniff.fileName("", false, "application/json; charset=utf-8"));
        assertEquals("shared", ShareSniff.fileName("..", false, null));
        assertEquals("_hidden.txt", ShareSniff.fileName(".hidden.txt", false, null));
        assertEquals("chat.zip", ShareSniff.fileName("chat", true, "application/octet-stream"));
        assertEquals("notes.xml", ShareSniff.fileName("notes", false, "text/xml"));
        assertEquals("chat", ShareSniff.fileName("chat", false, "application/octet-stream"));
        assertEquals("a.crdownload.txt", ShareSniff.fileName("a.crdownload", false, "text/plain"));
        for (String n : new String[] { null, "", ".", "..", ".x", "a.part", "a\u007fb", "a/b" }) {
            assertTrue(n, FolderPaths.listable(ShareSniff.fileName(n, false, "text/plain")));
        }
    }

    @Test
    public void fileName_leavesRoomForAFreeNameSuffix() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 120; i++) sb.append('가');   // 360 UTF-8 bytes
        String n = ShareSniff.fileName(sb + ".txt", false, null);
        assertTrue(n.endsWith(".txt"));
        assertTrue(FolderPaths.validName(FolderPaths.freeName(n, 50)));
    }

    // ------------------------------------------------------------------------------------------ the shared list

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> cases() throws IOException {
        try (InputStream in = ShareSniffTest.class.getResourceAsStream("/detect-cases.json")) {
            assertNotNull("detect-cases.json on the test classpath", in);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int k; (k = in.read(buf)) > 0; ) out.write(buf, 0, k);
            Json j = new Json(new String(out.toByteArray(), StandardCharsets.UTF_8));
            List<Map<String, Object>> list = new ArrayList<>();
            for (Object o : (List<Object>) j.value()) list.add((Map<String, Object>) o);
            return list;
        }
    }

    /** Just enough JSON for the case list: objects, arrays, strings, numbers, true, false, null. */
    private static final class Json {
        private final String s;
        private int i;

        Json(String s) { this.s = s; }

        Object value() {
            space();
            char c = s.charAt(i);
            if (c == '{') return object();
            if (c == '[') return array();
            if (c == '"') return string();
            if (s.startsWith("null", i)) { i += 4; return null; }
            if (s.startsWith("true", i)) { i += 4; return Boolean.TRUE; }
            if (s.startsWith("false", i)) { i += 5; return Boolean.FALSE; }
            int start = i;
            while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) i++;
            return Double.valueOf(s.substring(start, i));
        }

        private Map<String, Object> object() {
            Map<String, Object> m = new LinkedHashMap<>();
            i++;
            space();
            if (s.charAt(i) == '}') { i++; return m; }
            while (true) {
                space();
                String k = string();
                space();
                i++;   // :
                m.put(k, value());
                space();
                if (s.charAt(i++) == '}') return m;
            }
        }

        private List<Object> array() {
            List<Object> a = new ArrayList<>();
            i++;
            space();
            if (s.charAt(i) == ']') { i++; return a; }
            while (true) {
                a.add(value());
                space();
                if (s.charAt(i++) == ']') return a;
            }
        }

        private String string() {
            StringBuilder b = new StringBuilder();
            i++;
            while (true) {
                char c = s.charAt(i++);
                if (c == '"') return b.toString();
                if (c != '\\') { b.append(c); continue; }
                char e = s.charAt(i++);
                switch (e) {
                    case 'n': b.append('\n'); break;
                    case 'r': b.append('\r'); break;
                    case 't': b.append('\t'); break;
                    case 'b': b.append('\b'); break;
                    case 'f': b.append('\f'); break;
                    case 'u': b.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; break;
                    default: b.append(e);
                }
            }
        }

        private void space() {
            while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++;
        }
    }
}
