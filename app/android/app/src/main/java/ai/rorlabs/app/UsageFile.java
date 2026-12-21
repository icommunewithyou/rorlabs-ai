package ai.rorlabs.app;

import org.json.JSONException;
import org.json.JSONObject;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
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
 * The month files the app keeps in rorlabs/sns/screentime/YYYY-MM-&lt;device&gt;.json, one per phone, in the shape ror-mind.js
 * usageRows reads (the web also still reads a plain YYYY-MM.json; the app never rewrites one):
 * {"device":"&lt;16 letters and digits&gt;","days":{"YYYY-MM-DD":{"&lt;package&gt;":{"min":n,"night":n}}}}.
 * A day with no SNS use is written as {} (a day of zero, not a missing day). Only SNS packages and real days are ever
 * written, so nothing needs escaping. The app only rewrites the file named by its own id, and only while that file still
 * holds its own id ({@link #owned}), so no other phone's (or other install's) days are ever relabelled. The id is derived from
 * ANDROID_ID ({@link #deviceFrom}) so it survives a reinstall. Pure Java (org.json is part of Android; the tests bring the
 * real one).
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
    /** The ANDROID_ID many old emulators and some broken builds share: not an id of one phone. */
    private static final String SHARED_ANDROID_ID = "9774d56d682e549c";
    private static final String DEVICE_SALT = "ror-usage:";
    /** 256 bits in base 62 take 43 digits. */
    private static final int DIGEST_DIGITS = 43;

    private UsageFile() {}

    /** "sns/screentime/YYYY-MM-&lt;device&gt;.json" (relative to the rorlabs folder, as FolderPaths checks it). */
    public static String path(String month, String device) {
        if (!validDevice(device)) throw new IllegalArgumentException("device");
        return DIR + month + "-" + device + ".json";
    }

    /**
     * Whether this phone may rewrite the file: there is none yet (null or empty), or it holds this phone's id. A file with
     * another id, no id, or that cannot be read is left exactly as it is.
     */
    public static boolean owned(String json, String device) {
        if (json == null || json.trim().isEmpty()) return true;
        try { return device != null && device.equals(new JSONObject(json).optString("device", null)); }
        catch (JSONException | RuntimeException e) { return false; }
    }

    /**
     * This phone's id from its ANDROID_ID: the first 16 base-62 digits (most significant first) of SHA-256("ror-usage:" + id).
     * The same phone, app signing key and user give the same id after a reinstall; the raw ANDROID_ID never leaves the phone.
     * null when there is no usable ANDROID_ID (the caller then makes a random id).
     */
    public static String deviceFrom(String androidId) {
        if (androidId == null || androidId.isEmpty() || SHARED_ANDROID_ID.equalsIgnoreCase(androidId)) return null;
        byte[] digest;
        try { digest = MessageDigest.getInstance("SHA-256").digest((DEVICE_SALT + androidId).getBytes(StandardCharsets.UTF_8)); }
        catch (NoSuchAlgorithmException e) { return null; }
        BigInteger n = new BigInteger(1, digest), base = BigInteger.valueOf(ALPHABET.length());
        char[] digits = new char[DIGEST_DIGITS];
        for (int i = DIGEST_DIGITS - 1; i >= 0; i--) {
            BigInteger[] qr = n.divideAndRemainder(base);
            digits[i] = ALPHABET.charAt(qr[1].intValue());
            n = qr[0];
        }
        return new String(digits, 0, DEVICE_LEN);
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
