package ai.rorlabs.app;

import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.regex.Pattern;

/**
 * The month files the app keeps in rorlabs/sns/screentime/YYYY-MM.json, in the shape ror-mind.js usageRows reads:
 * {"device":"&lt;16 letters and digits&gt;","days":{"YYYY-MM-DD":{"&lt;package&gt;":{"min":n,"night":n}}}}.
 * A day with no SNS use is written as {} (a day of zero, not a missing day). Only SNS packages and real days are ever
 * written, so nothing needs escaping. Pure Java (org.json is part of Android; the tests bring the real one).
 */
public final class UsageFile {

    public static final String DIR = FolderPaths.SNS + "/" + FolderPaths.SCREENTIME + "/";
    /** A day has at most 25 hours (the day daylight saving ends): more is not a real number. */
    public static final int MAX_MIN = 25 * 60;
    /** Month files are small (31 days × 9 apps); a bigger one is not ours and is not read. */
    public static final int MAX_BYTES = 256 * 1024;
    public static final int DEVICE_LEN = 16;
    private static final String ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    private static final Pattern DAY = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final Pattern DEVICE = Pattern.compile("[A-Za-z0-9]{" + DEVICE_LEN + "}");

    private UsageFile() {}

    /** "sns/screentime/YYYY-MM.json" (relative to the rorlabs folder, as FolderPaths checks it). */
    public static String path(String month) {
        return DIR + month + ".json";
    }

    /** The months ("YYYY-MM") these days fall in, in order. */
    public static List<String> months(SortedMap<String, ?> days) {
        List<String> out = new ArrayList<>();
        for (String d : days.keySet()) {
            String m = d.substring(0, 7);
            if (!out.contains(m)) out.add(m);
        }
        return out;
    }

    /** The days of 'month' in a month file; anything missing, broken, out of range or not an SNS app is left out. */
    public static SortedMap<String, SortedMap<String, UsageMath.Day>> parse(String json, String month) {
        SortedMap<String, SortedMap<String, UsageMath.Day>> out = new TreeMap<>();
        if (json == null || json.isEmpty() || json.length() > MAX_BYTES) return out;
        JSONObject days;
        try { days = new JSONObject(json).optJSONObject("days"); }
        catch (JSONException | RuntimeException e) { return out; }
        if (days == null) return out;
        for (Iterator<String> it = days.keys(); it.hasNext(); ) {
            String day = it.next();
            JSONObject apps = days.optJSONObject(day);
            if (apps == null || !day.startsWith(month + "-") || !isDay(day)) continue;
            SortedMap<String, UsageMath.Day> kept = new TreeMap<>();
            for (String pkg : SnsPackages.ALL) {
                UsageMath.Day d = dayOf(apps.optJSONObject(pkg));
                if (d != null) kept.put(pkg, d);
            }
            out.put(day, kept);
        }
        return out;
    }

    /**
     * The month's days with each fresh day of that month put in place of the old one (the same day written twice keeps the
     * second). Days in 'weak' (possibly cut short: the phone no longer holds all of their events) only fill a day that is
     * missing. Neither input is changed.
     */
    public static SortedMap<String, SortedMap<String, UsageMath.Day>> merge(SortedMap<String, SortedMap<String, UsageMath.Day>> existing,
            SortedMap<String, SortedMap<String, UsageMath.Day>> fresh, String month, Set<String> weak) {
        SortedMap<String, SortedMap<String, UsageMath.Day>> out = new TreeMap<>();
        for (Map.Entry<String, SortedMap<String, UsageMath.Day>> e : existing.entrySet()) out.put(e.getKey(), new TreeMap<>(e.getValue()));
        for (Map.Entry<String, SortedMap<String, UsageMath.Day>> e : fresh.entrySet()) {
            String day = e.getKey();
            if (!day.startsWith(month + "-")) continue;
            if (weak.contains(day) && out.containsKey(day)) continue;
            out.put(day, new TreeMap<>(e.getValue()));
        }
        return out;
    }

    /** The file text: days and apps in order, only real days and SNS apps. */
    public static String write(String device, SortedMap<String, SortedMap<String, UsageMath.Day>> days) {
        if (!validDevice(device)) throw new IllegalArgumentException("device");
        StringBuilder b = new StringBuilder("{\"device\":\"").append(device).append("\",\"days\":{");
        boolean firstDay = true;
        for (Map.Entry<String, SortedMap<String, UsageMath.Day>> d : days.entrySet()) {
            if (!isDay(d.getKey())) continue;
            if (!firstDay) b.append(',');
            firstDay = false;
            b.append('"').append(d.getKey()).append("\":{");
            boolean firstApp = true;
            for (Map.Entry<String, UsageMath.Day> a : d.getValue().entrySet()) {
                if (!SnsPackages.has(a.getKey())) continue;
                if (!firstApp) b.append(',');
                firstApp = false;
                b.append('"').append(a.getKey()).append("\":{\"min\":").append(a.getValue().min).append(",\"night\":").append(a.getValue().night).append('}');
            }
            b.append('}');
        }
        return b.append("}}").toString();
    }

    public static String newDevice(Random random) {
        StringBuilder b = new StringBuilder(DEVICE_LEN);
        for (int i = 0; i < DEVICE_LEN; i++) b.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        return b.toString();
    }

    public static boolean validDevice(String s) {
        return s != null && DEVICE.matcher(s).matches();
    }

    private static boolean isDay(String s) {
        if (s == null || !DAY.matcher(s).matches()) return false;
        try { LocalDate.parse(s); return true; } catch (DateTimeParseException e) { return false; }
    }

    /** {min, night} with both whole numbers of minutes in 0..MAX_MIN; night above min is cut to min. */
    private static UsageMath.Day dayOf(JSONObject o) {
        if (o == null) return null;
        Object min = o.opt("min"), night = o.opt("night");
        if (!sane(min) || !sane(night)) return null;
        int m = (int) Math.round(((Number) min).doubleValue());
        int n = (int) Math.round(((Number) night).doubleValue());
        return new UsageMath.Day(m, Math.min(m, n));
    }

    private static boolean sane(Object v) {
        if (!(v instanceof Number)) return false;
        double d = ((Number) v).doubleValue();
        return !Double.isNaN(d) && d >= 0 && d <= MAX_MIN;
    }
}
