package ai.rorlabs.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;

/** Screen time arithmetic (UsageMath): foreground intervals → minutes and night minutes per local day. Pure, no Android. */
public class UsageMathTest {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");          // no daylight saving
    private static final ZoneId NEW_YORK = ZoneId.of("America/New_York");  // daylight saving
    private static final String KAKAO = "com.kakao.talk";
    private static final String INSTA = "com.instagram.android";

    private static long at(ZoneId z, int y, int mo, int d, int h, int mi) {
        return ZonedDateTime.of(LocalDateTime.of(y, mo, d, h, mi), z).toInstant().toEpochMilli();
    }

    private static List<long[]> spans(long... edges) {
        List<long[]> out = new ArrayList<>();
        for (int i = 0; i + 1 < edges.length; i += 2) out.add(new long[] { edges[i], edges[i + 1] });
        return out;
    }

    private static void day(Map<String, UsageMath.Day> m, String d, int min, int night) {
        UsageMath.Day x = m.get(d);
        assertTrue("no " + d + " in " + m.keySet(), x != null);
        assertEquals(d + " min", min, x.min);
        assertEquals(d + " night", night, x.night);
    }

    // ------------------------------------------------------------------------------------------------ split

    /**
     * 22:30–01:30 is two days. Night is 23:00 ≤ t or t &lt; 05:00 (spec), so the first day has 60 night minutes out of 90
     * (22:30–23:00 is evening) and the second all 90. The brief's "30+60+30" does not fit that definition; the spec wins.
     */
    @Test
    public void split_lateEveningIntoTheNextDay_isTwoDays() {
        SortedMap<String, UsageMath.Day> m = UsageMath.split(spans(at(SEOUL, 2026, 12, 20, 22, 30), at(SEOUL, 2026, 12, 21, 1, 30)), SEOUL);
        assertEquals(Arrays.asList("2026-12-20", "2026-12-21"), new ArrayList<>(m.keySet()));
        day(m, "2026-12-20", 90, 60);
        day(m, "2026-12-21", 90, 90);
    }

    @Test
    public void split_cutsAtFiveAndAtTwentyThree() {
        SortedMap<String, UsageMath.Day> m = UsageMath.split(spans(
            at(SEOUL, 2026, 12, 20, 4, 30), at(SEOUL, 2026, 12, 20, 5, 30),
            at(SEOUL, 2026, 12, 20, 22, 0), at(SEOUL, 2026, 12, 20, 23, 30)), SEOUL);
        assertEquals(1, m.size());
        day(m, "2026-12-20", 150, 60);
    }

    @Test
    public void split_daytimeIsNotNight() {
        SortedMap<String, UsageMath.Day> m = UsageMath.split(spans(at(SEOUL, 2026, 12, 20, 5, 0), at(SEOUL, 2026, 12, 20, 23, 0)), SEOUL);
        day(m, "2026-12-20", 18 * 60, 0);
    }

    /** Seconds are summed per day and rounded once (half up): three 20-second looks are one minute, not three zeros. */
    @Test
    public void split_roundsOncePerDay() {
        long t = at(SEOUL, 2026, 12, 20, 12, 0);
        SortedMap<String, UsageMath.Day> m = UsageMath.split(spans(t, t + 20_000, t + 60_000, t + 80_000, t + 120_000, t + 140_000), SEOUL);
        day(m, "2026-12-20", 1, 0);
        day(UsageMath.split(spans(t, t + 89_000), SEOUL), "2026-12-20", 1, 0);
        day(UsageMath.split(spans(t, t + 90_000), SEOUL), "2026-12-20", 2, 0);
        assertTrue("under half a minute is no minute: the day is left out", UsageMath.split(spans(t, t + 29_000), SEOUL).isEmpty());
    }

    @Test
    public void split_overlappingIntervalsCountOnce() {
        long ten = at(SEOUL, 2026, 12, 20, 10, 0);
        long min = 60_000;
        SortedMap<String, UsageMath.Day> m = UsageMath.split(spans(ten, ten + 30 * min, ten + 15 * min, ten + 45 * min, ten + 5 * min, ten + 10 * min), SEOUL);
        day(m, "2026-12-20", 45, 0);
    }

    @Test
    public void split_ignoresEmptyAndBackwardIntervals() {
        long t = at(SEOUL, 2026, 12, 20, 10, 0);
        assertTrue(UsageMath.split(spans(t, t, t + 60_000, t), SEOUL).isEmpty());
        assertTrue(UsageMath.split(Collections.<long[]>emptyList(), SEOUL).isEmpty());
        assertTrue(UsageMath.split(Collections.singletonList(new long[] { t }), SEOUL).isEmpty());
    }

    /** New York, 8 March 2026: 02:00 jumps to 03:00. 01:30 EST to 03:30 EDT is one real hour, all of it night. */
    @Test
    public void split_springForwardCountsRealMinutes() {
        long from = at(NEW_YORK, 2026, 3, 8, 1, 30), to = at(NEW_YORK, 2026, 3, 8, 3, 30);
        assertEquals(60 * 60_000L, to - from);
        day(UsageMath.split(spans(from, to), NEW_YORK), "2026-03-08", 60, 60);
        // the whole local day is 23 hours; night is 00:00–05:00 (4 real hours) and 23:00–24:00
        long start = at(NEW_YORK, 2026, 3, 8, 0, 0), end = at(NEW_YORK, 2026, 3, 9, 0, 0);
        day(UsageMath.split(spans(start, end), NEW_YORK), "2026-03-08", 23 * 60, 5 * 60);
    }

    /** New York, 1 November 2026: 02:00 EDT falls back to 01:00 EST, so 01:30 happens twice. */
    @Test
    public void split_fallBackCountsRealMinutes() {
        long first = ZonedDateTime.of(LocalDateTime.of(2026, 11, 1, 1, 30), NEW_YORK).withEarlierOffsetAtOverlap().toInstant().toEpochMilli();
        long second = ZonedDateTime.of(LocalDateTime.of(2026, 11, 1, 1, 30), NEW_YORK).withLaterOffsetAtOverlap().toInstant().toEpochMilli();
        assertEquals(60 * 60_000L, second - first);
        day(UsageMath.split(spans(first, second), NEW_YORK), "2026-11-01", 60, 60);
        long start = at(NEW_YORK, 2026, 11, 1, 0, 0), end = at(NEW_YORK, 2026, 11, 2, 0, 0);
        day(UsageMath.split(spans(start, end), NEW_YORK), "2026-11-01", 25 * 60, 7 * 60);
        day(UsageMath.split(spans(at(NEW_YORK, 2026, 11, 1, 22, 30), at(NEW_YORK, 2026, 11, 1, 23, 30)), NEW_YORK), "2026-11-01", 60, 30);
    }

    @Test
    public void split_sameInstantIsADifferentDayInAnotherZone() {
        long t = at(SEOUL, 2026, 12, 21, 8, 0);   // 23:00 UTC on the 20th
        day(UsageMath.split(spans(t, t + 30 * 60_000L), SEOUL), "2026-12-21", 30, 0);
        day(UsageMath.split(spans(t, t + 30 * 60_000L), ZoneId.of("UTC")), "2026-12-20", 30, 30);
    }

    // ------------------------------------------------------------------------------------------------ events → intervals

    private static UsageMath.Event ev(String pkg, String cls, int type, long t) {
        return new UsageMath.Event(pkg, cls, type, t);
    }

    private static void span(List<long[]> got, int i, long from, long to) {
        assertTrue("only " + got.size() + " intervals", i < got.size());
        assertEquals("start of " + i, from, got.get(i)[0]);
        assertEquals("end of " + i, to, got.get(i)[1]);
    }

    @Test
    public void intervals_resumedToPausedPerPackage_onlySnsApps() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Arrays.asList(
            ev(KAKAO, "Main", UsageMath.FOREGROUND, t + 10), ev(KAKAO, "Main", UsageMath.BACKGROUND, t + 20),
            ev("com.example.maps", "Map", UsageMath.FOREGROUND, t + 30), ev("com.example.maps", "Map", UsageMath.BACKGROUND, t + 40),
            ev(INSTA, "Feed", UsageMath.FOREGROUND, t + 50), ev(INSTA, "Feed", UsageMath.BACKGROUND, t + 70)), t, t + 100);
        assertEquals(2, m.size());
        span(m.get(KAKAO), 0, t + 10, t + 20);
        span(m.get(INSTA), 0, t + 50, t + 70);
    }

    @Test
    public void intervals_openAtEitherEndAreClippedToTheWindow() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Arrays.asList(
            ev(KAKAO, "Main", UsageMath.BACKGROUND, t + 10),        // was already open when the window began
            ev(KAKAO, "Main", UsageMath.FOREGROUND, t + 80)), t, t + 100);   // still open now
        span(m.get(KAKAO), 0, t, t + 10);
        span(m.get(KAKAO), 1, t + 80, t + 100);
    }

    @Test
    public void intervals_movingBetweenScreensOfOneAppIsOneInterval() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Arrays.asList(
            ev(KAKAO, "List", UsageMath.FOREGROUND, t + 10), ev(KAKAO, "Chat", UsageMath.FOREGROUND, t + 20),
            ev(KAKAO, "List", UsageMath.BACKGROUND, t + 21), ev(KAKAO, "List", UsageMath.STOPPED, t + 22),
            ev(KAKAO, "Chat", UsageMath.BACKGROUND, t + 40)), t, t + 100);
        assertEquals(1, m.get(KAKAO).size());
        span(m.get(KAKAO), 0, t + 10, t + 40);
    }

    @Test
    public void intervals_screenOffAndShutdownCloseEverything() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Arrays.asList(
            ev(KAKAO, "Main", UsageMath.FOREGROUND, t + 10), ev("android", null, UsageMath.SCREEN_OFF, t + 20),
            ev(INSTA, "Feed", UsageMath.FOREGROUND, t + 30), ev("android", null, UsageMath.SHUTDOWN, t + 40),
            ev(KAKAO, "Main", UsageMath.BACKGROUND, t + 50)), t, t + 100);   // a late pause after the screen went off adds nothing
        assertEquals(1, m.get(KAKAO).size());
        span(m.get(KAKAO), 0, t + 10, t + 20);
        span(m.get(INSTA), 0, t + 30, t + 40);
    }

    @Test
    public void intervals_theLockScreenClosesEverything() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Arrays.asList(
            ev(KAKAO, "Main", UsageMath.FOREGROUND, t + 10), ev("android", null, UsageMath.KEYGUARD_SHOWN, t + 25),
            ev(KAKAO, "Main", UsageMath.BACKGROUND, t + 60)), t, t + 100);
        assertEquals(1, m.get(KAKAO).size());
        span(m.get(KAKAO), 0, t + 10, t + 25);
    }

    /** Another app coming to the front ends an SNS interval whose pause never came; the other app adds nothing itself. */
    @Test
    public void intervals_anotherAppInFrontClosesAnOpenSnsApp() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Arrays.asList(
            ev(KAKAO, "Main", UsageMath.FOREGROUND, t + 10), ev("com.example.maps", "Map", UsageMath.FOREGROUND, t + 30),
            ev("com.example.maps", "Map", UsageMath.BACKGROUND, t + 50)), t, t + 100);
        assertEquals(1, m.size());
        span(m.get(KAKAO), 0, t + 10, t + 30);
    }

    /** An SNS app already in front when the window began counts only until another app came to the front. */
    @Test
    public void intervals_openFromTheStartEndsAtTheFirstOtherApp() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Arrays.asList(
            ev("com.example.maps", "Map", UsageMath.FOREGROUND, t + 20), ev(KAKAO, "Main", UsageMath.BACKGROUND, t + 70)), t, t + 100);
        span(m.get(KAKAO), 0, t, t + 20);
    }

    @Test
    public void intervals_aStopWithNothingOpenAddsNothing() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Collections.singletonList(ev(KAKAO, "Main", UsageMath.STOPPED, t + 10)), t, t + 100);
        assertTrue(m.isEmpty());
    }

    @Test
    public void intervals_eventsOutsideTheWindowAreClipped() {
        long t = 1_000_000L;
        Map<String, List<long[]>> m = UsageMath.intervals(Arrays.asList(
            ev(KAKAO, "Main", UsageMath.FOREGROUND, t - 50), ev(KAKAO, "Main", UsageMath.BACKGROUND, t + 10)), t, t + 100);
        span(m.get(KAKAO), 0, t, t + 10);
    }

    // ------------------------------------------------------------------------------------------------ collect, window

    @Test
    public void collect_givesEveryDayOfTheWindow_withEachAppsMinutes() {
        long from = at(SEOUL, 2026, 12, 15, 0, 0), now = at(SEOUL, 2026, 12, 21, 9, 0);
        SortedMap<String, SortedMap<String, UsageMath.Day>> d = UsageMath.collect(Arrays.asList(
            ev(KAKAO, "Main", UsageMath.FOREGROUND, at(SEOUL, 2026, 12, 20, 22, 30)),
            ev(KAKAO, "Main", UsageMath.BACKGROUND, at(SEOUL, 2026, 12, 21, 1, 30)),
            ev(INSTA, "Feed", UsageMath.FOREGROUND, at(SEOUL, 2026, 12, 21, 8, 0))), from, now, SEOUL);
        assertEquals(Arrays.asList("2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"), new ArrayList<>(d.keySet()));
        assertTrue("a day without SNS is a day of zero, still written", d.get("2026-12-15").isEmpty());
        day(d.get("2026-12-20"), KAKAO, 90, 60);
        day(d.get("2026-12-21"), KAKAO, 90, 90);
        day(d.get("2026-12-21"), INSTA, 60, 0);   // still open now: up to now
    }

    @Test
    public void windowStart_isLocalMidnightSixDaysBack() {
        long now = at(SEOUL, 2026, 12, 21, 9, 0);
        assertEquals(at(SEOUL, 2026, 12, 15, 0, 0), UsageMath.windowStart(now, SEOUL, 7));
        assertEquals(at(SEOUL, 2026, 12, 21, 0, 0), UsageMath.windowStart(now, SEOUL, 1));
    }

    @Test
    public void dayOf_isTheLocalDate() {
        assertEquals("2026-12-21", UsageMath.dayOf(at(SEOUL, 2026, 12, 21, 0, 0), SEOUL));
        assertEquals("2026-12-20", UsageMath.dayOf(at(SEOUL, 2026, 12, 21, 0, 0) - 1, SEOUL));
        assertEquals(at(SEOUL, 2026, 12, 21, 0, 0), UsageMath.startOf("2026-12-21", SEOUL));
    }
}
