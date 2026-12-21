package ai.rorlabs.app;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.SortedMap;
import java.util.TreeMap;

/**
 * SNS screen time arithmetic, pure Java (no Android) so UsageMathTest runs on the host. java.time needs API 26: the app only
 * calls this on 26+ (RorUsagePlugin and UsageJob check first).
 *
 * <ul>
 *   <li>{@link #intervals}: usage events → foreground intervals per SNS app, clipped to the query window.</li>
 *   <li>{@link #split}: one app's intervals → per local day {min, night}. Night is 23:00 ≤ t or t &lt; 05:00 in the device's
 *       zone (the same rule as ror-mind.js), so a span is cut at midnight, 05:00 and 23:00. Real elapsed time is counted, so
 *       a day with a daylight-saving change has 23 or 25 hours.</li>
 *   <li>Rounding: milliseconds are summed per day and app and rounded once to whole minutes (half up). Night minutes are
 *       rounded the same way from a smaller sum, so night never exceeds min. A day under half a minute is left out.</li>
 * </ul>
 */
public final class UsageMath {

    public static final int NIGHT_FROM = 23;
    public static final int NIGHT_TO = 5;
    /** UsageEvents.Event types (the values are stable platform constants). */
    public static final int FOREGROUND = 1;   // ACTIVITY_RESUMED (29+), MOVE_TO_FOREGROUND before
    public static final int BACKGROUND = 2;   // ACTIVITY_PAUSED (29+), MOVE_TO_BACKGROUND before
    public static final int SCREEN_OFF = 16;  // SCREEN_NON_INTERACTIVE (28+)
    public static final int KEYGUARD_SHOWN = 17;   // KEYGUARD_SHOWN (28+)
    public static final int STOPPED = 23;     // ACTIVITY_STOPPED (29+)
    public static final int SHUTDOWN = 26;    // DEVICE_SHUTDOWN (29+)
    private static final long MINUTE = 60_000L;

    /** One app on one day: whole minutes, and the part of them at night. */
    public static final class Day {
        public final int min;
        public final int night;
        public Day(int min, int night) { this.min = min; this.night = night; }
    }

    /** One usage event: the app, its screen (class name, may be null), the type and the time in ms. */
    public static final class Event {
        final String pkg;
        final String cls;
        final int type;
        final long time;
        public Event(String pkg, String cls, int type, long time) { this.pkg = pkg; this.cls = cls; this.type = type; this.time = time; }
    }

    private UsageMath() {}

    // ---------------------------------------------------------------------------------------------------- days

    /** Per local day "YYYY-MM-DD" → {min, night} of one app's foreground intervals ({start, end} in ms; overlaps count once). */
    public static SortedMap<String, Day> split(List<long[]> spans, ZoneId zone) {
        Map<String, long[]> ms = new TreeMap<>();
        for (long[] s : union(spans)) addSpan(ms, s[0], s[1], zone);
        SortedMap<String, Day> out = new TreeMap<>();
        for (Map.Entry<String, long[]> e : ms.entrySet()) {
            int min = minutes(e.getValue()[0]);
            if (min > 0) out.put(e.getKey(), new Day(min, minutes(e.getValue()[1])));
        }
        return out;
    }

    /** Every local day from 'from' to 'to' (empty when nothing was used) → app → {min, night}. */
    public static SortedMap<String, SortedMap<String, Day>> collect(List<Event> events, long from, long to, ZoneId zone) {
        SortedMap<String, SortedMap<String, Day>> out = new TreeMap<>();
        if (to < from) return out;
        LocalDate last = local(to, zone).toLocalDate();
        for (LocalDate d = local(from, zone).toLocalDate(); !d.isAfter(last); d = d.plusDays(1)) out.put(d.toString(), new TreeMap<>());
        for (Map.Entry<String, List<long[]>> app : intervals(events, from, to).entrySet()) {
            for (Map.Entry<String, Day> day : split(app.getValue(), zone).entrySet()) {
                SortedMap<String, Day> apps = out.get(day.getKey());
                if (apps != null) apps.put(app.getKey(), day.getValue());
            }
        }
        return out;
    }

    /** Local midnight 'days - 1' days before the day of 'now': the start of a window of 'days' days ending today. */
    public static long windowStart(long now, ZoneId zone, int days) {
        return local(now, zone).toLocalDate().minusDays(Math.max(0, days - 1)).atStartOfDay(zone).toInstant().toEpochMilli();
    }

    public static String dayOf(long t, ZoneId zone) {
        return local(t, zone).toLocalDate().toString();
    }

    public static long startOf(String day, ZoneId zone) {
        return LocalDate.parse(day).atStartOfDay(zone).toInstant().toEpochMilli();
    }

    private static ZonedDateTime local(long t, ZoneId zone) {
        return Instant.ofEpochMilli(t).atZone(zone);
    }

    private static int minutes(long ms) {
        return (int) ((ms + MINUTE / 2) / MINUTE);
    }

    private static boolean night(int hour) {
        return hour >= NIGHT_FROM || hour < NIGHT_TO;
    }

    /** Sorted, merged copies of the valid spans (end after start). */
    private static List<long[]> union(List<long[]> spans) {
        List<long[]> s = new ArrayList<>();
        if (spans != null) for (long[] x : spans) if (x != null && x.length >= 2 && x[1] > x[0]) s.add(new long[] { x[0], x[1] });
        Collections.sort(s, (a, b) -> Long.compare(a[0], b[0]));
        List<long[]> out = new ArrayList<>();
        for (long[] x : s) {
            long[] last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && x[0] <= last[1]) last[1] = Math.max(last[1], x[1]);
            else out.add(x);
        }
        return out;
    }

    /** Adds [from, to) to the day sums, cut at local midnight, 05:00 and 23:00. */
    private static void addSpan(Map<String, long[]> ms, long from, long to, ZoneId zone) {
        for (long t = from; t < to; ) {
            ZonedDateTime here = local(t, zone);
            long next = Math.min(to, nextCut(here.toLocalDate(), t, zone));
            long[] acc = ms.get(here.toLocalDate().toString());
            if (acc == null) ms.put(here.toLocalDate().toString(), acc = new long[2]);
            acc[0] += next - t;
            if (night(here.getHour())) acc[1] += next - t;
            t = next;
        }
    }

    /** The first of 05:00, 23:00 (that day) and the next midnight that comes after t. */
    private static long nextCut(LocalDate day, long t, ZoneId zone) {
        long best = day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
        for (int h : new int[] { NIGHT_TO, NIGHT_FROM }) {
            long c = ZonedDateTime.of(day, LocalTime.of(h, 0), zone).toInstant().toEpochMilli();
            if (c > t && c < best) best = c;
        }
        return best > t ? best : Long.MAX_VALUE;
    }

    // ---------------------------------------------------------------------------------------------------- events

    /**
     * Foreground intervals per SNS app inside [from, to]. An app is in front from its first resumed screen until its last
     * paused one (moving between its own screens is one interval). The screen going off, the lock screen, a shutdown or
     * another (non-SNS) app coming to the front ends every SNS interval: a missed pause never runs on. An app already in front
     * when the window began (its first event is a pause) counts from 'from' — but not past the first of those cuts. One
     * still in front at the end counts up to 'to'. Other apps' events count for nothing else.
     * Events come from UsageJob: the SNS apps' own, every app's coming to the front, and the cuts above.
     */
    public static Map<String, List<long[]>> intervals(List<Event> events, long from, long to) {
        List<Event> sorted = new ArrayList<>();
        if (events != null) for (Event e : events) if (e != null) sorted.add(e);
        Collections.sort(sorted, (a, b) -> Long.compare(a.time, b.time));
        Map<String, Set<String>> open = new HashMap<>();
        Map<String, Long> since = new HashMap<>();
        Set<String> seen = new HashSet<>();
        Map<String, List<long[]>> out = new TreeMap<>();
        long firstCut = Long.MAX_VALUE;
        for (Event e : sorted) {
            long t = Math.max(from, Math.min(to, e.time));
            if (isCut(e)) {
                for (String pkg : new ArrayList<>(open.keySet())) close(out, open, since, pkg, t);
                firstCut = Math.min(firstCut, t);
                continue;
            }
            if (!SnsPackages.has(e.pkg)) continue;
            String cls = e.cls == null ? "" : e.cls;
            boolean first = seen.add(e.pkg);
            Set<String> front = open.get(e.pkg);
            if (e.type == FOREGROUND) {
                if (front == null) {
                    open.put(e.pkg, front = new HashSet<>());
                    since.put(e.pkg, t);
                }
                front.add(cls);
            } else if (e.type == BACKGROUND || e.type == STOPPED) {
                if (front != null) {
                    front.remove(cls);
                    if (front.isEmpty()) close(out, open, since, e.pkg, t);
                } else if (first && e.type == BACKGROUND) {
                    add(out, e.pkg, from, Math.min(t, firstCut));
                }
            }
        }
        for (String pkg : new ArrayList<>(open.keySet())) close(out, open, since, pkg, to);
        return out;
    }

    /** Whether an event ends every open SNS interval. */
    public static boolean isCut(Event e) {
        return e.type == SCREEN_OFF || e.type == KEYGUARD_SHOWN || e.type == SHUTDOWN || (e.type == FOREGROUND && !SnsPackages.has(e.pkg));
    }

    /** Whether UsageJob keeps an event for {@link #intervals}: the SNS apps' own, and every cut. */
    public static boolean wanted(String pkg, int type) {
        return SnsPackages.has(pkg) || type == SCREEN_OFF || type == KEYGUARD_SHOWN || type == SHUTDOWN || type == FOREGROUND;
    }

    private static void close(Map<String, List<long[]>> out, Map<String, Set<String>> open, Map<String, Long> since, String pkg, long t) {
        open.remove(pkg);
        Long start = since.remove(pkg);
        if (start != null) add(out, pkg, start, t);
    }

    private static void add(Map<String, List<long[]>> out, String pkg, long start, long end) {
        if (end <= start) return;
        List<long[]> list = out.get(pkg);
        if (list == null) out.put(pkg, list = new ArrayList<>());
        list.add(new long[] { start, end });
    }
}
