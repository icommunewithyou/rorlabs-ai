package ai.rorlabs.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.SortedMap;
import java.util.TreeMap;

/** The month files rorlabs/sns/screentime/YYYY-MM.json (UsageFile): written, read back and merged. Pure, no Android. */
public class UsageFileTest {

    private static final String DEV = "Ab3dEf7hIj0lMn9p";
    private static final String KAKAO = "com.kakao.talk";
    private static final String INSTA = "com.instagram.android";

    private static SortedMap<String, UsageMath.Day> apps(Object... kv) {
        SortedMap<String, UsageMath.Day> m = new TreeMap<>();
        for (int i = 0; i + 2 < kv.length; i += 3) m.put((String) kv[i], new UsageMath.Day((Integer) kv[i + 1], (Integer) kv[i + 2]));
        return m;
    }

    private static SortedMap<String, SortedMap<String, UsageMath.Day>> days(Object... kv) {
        SortedMap<String, SortedMap<String, UsageMath.Day>> m = new TreeMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            @SuppressWarnings("unchecked") SortedMap<String, UsageMath.Day> a = (SortedMap<String, UsageMath.Day>) kv[i + 1];
            m.put((String) kv[i], a);
        }
        return m;
    }

    @Test
    public void write_givesTheShapeTheWebReads() {
        String json = UsageFile.write(DEV, days("2026-12-20", apps(KAKAO, 90, 60, INSTA, 5, 0), "2026-12-21", apps()));
        assertEquals("{\"device\":\"" + DEV + "\",\"days\":{\"2026-12-20\":{\"com.instagram.android\":{\"min\":5,\"night\":0},"
            + "\"com.kakao.talk\":{\"min\":90,\"night\":60}},\"2026-12-21\":{}}}", json);
    }

    @Test
    public void parse_readsBackWhatWriteWrote() {
        SortedMap<String, SortedMap<String, UsageMath.Day>> d = days("2026-12-01", apps(KAKAO, 1, 0), "2026-12-31", apps(INSTA, 300, 120));
        assertEquals(UsageFile.write(DEV, d), UsageFile.write(DEV, UsageFile.parse(UsageFile.write(DEV, d), "2026-12")));
    }

    @Test
    public void parse_keepsOnlyThatMonthsDaysAndSnsAppsWithSaneNumbers() {
        String json = "{\"device\":\"x\",\"days\":{"
            + "\"2026-11-30\":{\"com.kakao.talk\":{\"min\":9,\"night\":0}},"         // another month
            + "\"2026-12-2\":{\"com.kakao.talk\":{\"min\":9,\"night\":0}},"          // not a day
            + "\"2026-12-02\":{\"com.example.maps\":{\"min\":9,\"night\":0},"        // not an SNS app
            + "\"com.kakao.talk\":{\"min\":-1,\"night\":0},"                         // negative
            + "\"com.whatsapp\":{\"min\":\"7\",\"night\":0},"                        // not a number
            + "\"com.instagram.android\":{\"min\":10,\"night\":40},"                 // night over the day: capped
            + "\"com.google.android.youtube\":{\"min\":3000,\"night\":0}},"          // over a day: dropped
            + "\"2026-12-03\":[1,2]}}";
        SortedMap<String, SortedMap<String, UsageMath.Day>> d = UsageFile.parse(json, "2026-12");
        assertEquals(Collections.singletonList("2026-12-02"), Arrays.asList(d.keySet().toArray()));
        assertEquals(Collections.singletonList(INSTA), Arrays.asList(d.get("2026-12-02").keySet().toArray()));
        assertEquals(10, d.get("2026-12-02").get(INSTA).min);
        assertEquals(10, d.get("2026-12-02").get(INSTA).night);
    }

    @Test
    public void parse_ofNothingOrJunkIsEmpty() {
        assertTrue(UsageFile.parse(null, "2026-12").isEmpty());
        assertTrue(UsageFile.parse("", "2026-12").isEmpty());
        assertTrue(UsageFile.parse("not json", "2026-12").isEmpty());
        assertTrue(UsageFile.parse("[]", "2026-12").isEmpty());
        assertTrue(UsageFile.parse("{\"days\":5}", "2026-12").isEmpty());
    }

    /** The same day written twice keeps one: the second run's numbers replace the first run's, nothing is added up. */
    @Test
    public void merge_sameDayTwiceKeepsOne() {
        SortedMap<String, SortedMap<String, UsageMath.Day>> first = days("2026-12-20", apps(KAKAO, 30, 0, INSTA, 10, 0));
        SortedMap<String, SortedMap<String, UsageMath.Day>> again = days("2026-12-20", apps(KAKAO, 45, 5));
        String once = UsageFile.write(DEV, UsageFile.merge(UsageFile.parse("", "2026-12"), first, "2026-12", Collections.<String>emptySet()));
        String twice = UsageFile.write(DEV, UsageFile.merge(UsageFile.parse(once, "2026-12"), again, "2026-12", Collections.<String>emptySet()));
        assertEquals(UsageFile.write(DEV, again), twice);
        String thrice = UsageFile.write(DEV, UsageFile.merge(UsageFile.parse(twice, "2026-12"), again, "2026-12", Collections.<String>emptySet()));
        assertEquals(twice, thrice);
    }

    @Test
    public void merge_keepsTheMonthsOtherDays_andLeavesOtherMonthsOut() {
        SortedMap<String, SortedMap<String, UsageMath.Day>> old = days("2026-12-01", apps(KAKAO, 12, 0), "2026-12-20", apps(KAKAO, 1, 0));
        SortedMap<String, SortedMap<String, UsageMath.Day>> fresh = days("2026-11-30", apps(KAKAO, 99, 0), "2026-12-20", apps(), "2026-12-21", apps(INSTA, 4, 0));
        SortedMap<String, SortedMap<String, UsageMath.Day>> m = UsageFile.merge(old, fresh, "2026-12", Collections.<String>emptySet());
        assertEquals(Arrays.asList("2026-12-01", "2026-12-20", "2026-12-21"), Arrays.asList(m.keySet().toArray(new String[0])));
        assertEquals(12, m.get("2026-12-01").get(KAKAO).min);
        assertTrue("a day used for nothing replaces the old numbers with nothing", m.get("2026-12-20").isEmpty());
        assertEquals(4, m.get("2026-12-21").get(INSTA).min);
    }

    /** Days the phone may no longer hold whole (before its oldest kept event) only fill a gap, never overwrite. */
    @Test
    public void merge_partialDaysOnlyFillGaps() {
        SortedMap<String, SortedMap<String, UsageMath.Day>> old = days("2026-12-15", apps(KAKAO, 80, 0));
        SortedMap<String, SortedMap<String, UsageMath.Day>> fresh = days("2026-12-15", apps(KAKAO, 3, 0), "2026-12-16", apps(KAKAO, 2, 0), "2026-12-17", apps(KAKAO, 50, 0));
        SortedMap<String, SortedMap<String, UsageMath.Day>> m = UsageFile.merge(old, fresh, "2026-12", new HashSet<>(Arrays.asList("2026-12-15", "2026-12-16")));
        assertEquals(80, m.get("2026-12-15").get(KAKAO).min);
        assertEquals(2, m.get("2026-12-16").get(KAKAO).min);
        assertEquals(50, m.get("2026-12-17").get(KAKAO).min);
    }

    @Test
    public void merge_leavesItsInputsAlone() {
        SortedMap<String, SortedMap<String, UsageMath.Day>> old = days("2026-12-01", apps(KAKAO, 12, 0));
        SortedMap<String, SortedMap<String, UsageMath.Day>> fresh = days("2026-12-02", apps(KAKAO, 1, 0));
        UsageFile.merge(old, fresh, "2026-12", Collections.<String>emptySet());
        assertEquals(1, old.size());
        assertEquals(1, fresh.size());
    }

    /** Each phone writes its own file, named by its id, so no phone ever rewrites another's days. */
    @Test
    public void months_andPathsNamedByDevice() {
        assertEquals(Arrays.asList("2026-11", "2026-12"), UsageFile.months(days("2026-11-30", apps(), "2026-12-01", apps(), "2026-12-02", apps())));
        assertEquals("sns/screentime/2026-12-" + DEV + ".json", UsageFile.path("2026-12", DEV));
        assertTrue(FolderPaths.overwrites(FolderPaths.check(UsageFile.path("2026-12", DEV))));
    }

    /** A file under this phone's name but holding another id (copied in, or a different install) is not relabelled or rewritten. */
    @Test
    public void owned_onlyAMissingFileOrOneWithThisPhonesId() {
        assertTrue("no file yet", UsageFile.owned(null, DEV));
        assertTrue("an empty file (a write cut short)", UsageFile.owned("", DEV));
        assertTrue(UsageFile.owned(UsageFile.write(DEV, days("2026-12-20", apps(KAKAO, 1, 0))), DEV));
        assertFalse("another phone's id", UsageFile.owned(UsageFile.write("Zz9yXx8wVv7uTt6s", days("2026-12-20", apps(KAKAO, 1, 0))), DEV));
        assertFalse("no id at all", UsageFile.owned("{\"days\":{}}", DEV));
        assertFalse("not ours to judge: broken", UsageFile.owned("{\"device\":", DEV));
        assertFalse(UsageFile.owned("[]", DEV));
    }

    /** The id survives a reinstall: derived from ANDROID_ID (per signing key and user since Android 8), never the raw value. */
    @Test
    public void deviceFrom_isAStableDigestOfTheAndroidId() {
        assertEquals("RCgZFfN8AdoaCLHF", UsageFile.deviceFrom("9a8b7c6d5e4f3a2b"));
        assertEquals("bY7phQntZZy0NLSg", UsageFile.deviceFrom("0123456789abcdef"));
        assertEquals(UsageFile.deviceFrom("9a8b7c6d5e4f3a2b"), UsageFile.deviceFrom("9a8b7c6d5e4f3a2b"));
        assertTrue(UsageFile.validDevice(UsageFile.deviceFrom("x")));
        assertFalse(UsageFile.deviceFrom("9a8b7c6d5e4f3a2b").contains("9a8b"));
        assertEquals(null, UsageFile.deviceFrom(null));
        assertEquals(null, UsageFile.deviceFrom(""));
        assertEquals("the id old emulators all share", null, UsageFile.deviceFrom("9774d56d682e549c"));
    }

    @Test
    public void deviceId_is16LettersAndDigits() {
        String id = UsageFile.newDevice(new java.util.Random(7));
        assertTrue(id, UsageFile.validDevice(id));
        assertFalse(UsageFile.validDevice("short"));
        assertFalse(UsageFile.validDevice("Ab3dEf7hIj0lMn9-"));
        assertFalse(UsageFile.validDevice(null));
        assertFalse(id.equals(UsageFile.newDevice(new java.util.Random(8))));
    }
}
