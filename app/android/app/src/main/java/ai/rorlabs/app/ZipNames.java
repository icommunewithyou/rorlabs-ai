package ai.rorlabs.app;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.BooleanSupplier;

/**
 * The entry names of a shared ZIP, read without inflating anything. Pure Java, so ZipNamesTest runs on the host.
 * central(): the end record and the central directory, as the page's RORZip.list does (ror-zip.js): real sizes even for
 * entries written with a data descriptor. local(): for a stream that cannot seek, the local headers one after another,
 * skipping each entry's compressed bytes; the scan stops at an entry whose size is only given after its data.
 * As on the page: ZIP64 is refused, folders are left out, names are UTF-8 when flagged or plain ASCII, else Korean
 * (CP949). Also left out, because the page cannot read them: encrypted entries and methods other than stored/deflate.
 * Names over 1 KB are skipped, at most 20000 entries are listed, and a deadline stops the scan (refused "timeout").
 */
public final class ZipNames {

    /** Random access to the ZIP's bytes; read returns -1 past the end. */
    public interface Source {
        long size() throws IOException;
        int read(long pos, byte[] buf, int off, int len) throws IOException;
    }

    /** names[i] with sizes[i] (uncompressed; -1 when not known), or refused: notzip, zip64, bad, big, timeout. */
    public static final class Result {
        public final List<String> names;
        public final List<Long> sizes;
        public final String refused;
        Result(List<String> names, List<Long> sizes, String refused) {
            this.names = Collections.unmodifiableList(names);
            this.sizes = Collections.unmodifiableList(sizes);
            this.refused = refused;
        }
        static Result no(String why) { return new Result(new ArrayList<>(), new ArrayList<>(), why); }
    }

    private static final int EOCD_SIG = 0x06054b50;
    private static final int CEN_SIG = 0x02014b50;
    private static final int LOC_SIG = 0x04034b50;
    private static final int Z64_LOCATOR_SIG = 0x07064b50;
    private static final int EOCD_LEN = 22;
    private static final int CEN_LEN = 46;
    private static final int LOC_LEN = 30;
    private static final int Z64_LOCATOR_LEN = 20;
    private static final int MAX_COMMENT = 0xffff;
    private static final int FULL16 = 0xffff;
    private static final long FULL32 = 0xffffffffL;
    private static final int FLAG_ENCRYPTED = 0x1;
    private static final int FLAG_DESCRIPTOR = 0x8;
    private static final int FLAG_UTF8 = 0x800;
    private static final int STORED = 0;
    private static final int DEFLATE = 8;
    /** The page's limit for the central directory (ror-zip.js MAX_CD). */
    private static final long MAX_CD = 32L << 20;
    static final int MAX_NAME_BYTES = 1024;
    static final int MAX_ENTRIES = 20000;
    private static final Charset KOREAN = korean();

    private ZipNames() {}

    // ------------------------------------------------------------------------------------------ central directory

    public static Result central(Source src, BooleanSupplier late) throws IOException {
        long size = src.size();
        if (size < EOCD_LEN) return Result.no("notzip");
        long from = Math.max(0L, size - EOCD_LEN - MAX_COMMENT - Z64_LOCATOR_LEN);
        byte[] tail = new byte[(int) (size - from)];
        if (readFully(src, from, tail, tail.length) < tail.length) return Result.no("bad");
        int at = -1;
        for (int i = tail.length - EOCD_LEN; i >= 0; i--) if (u32(tail, i) == (EOCD_SIG & FULL32)) { at = i; break; }
        if (at < 0) return Result.no("notzip");
        int count = u16(tail, at + 10);
        long cdSize = u32(tail, at + 12), cdOffset = u32(tail, at + 16);
        boolean locator = at >= Z64_LOCATOR_LEN && u32(tail, at - Z64_LOCATOR_LEN) == (Z64_LOCATOR_SIG & FULL32);
        if (locator || count == FULL16 || cdSize == FULL32 || cdOffset == FULL32) return Result.no("zip64");
        if (cdSize > MAX_CD) return Result.no("big");
        if (cdOffset + cdSize > from + at) return Result.no("bad");

        List<String> names = new ArrayList<>();
        List<Long> sizes = new ArrayList<>();
        byte[] head = new byte[CEN_LEN];
        long pos = cdOffset, end = cdOffset + cdSize;
        for (int n = 0; n < count && names.size() < MAX_ENTRIES; n++) {
            if (late.getAsBoolean()) return Result.no("timeout");
            if (pos + CEN_LEN > end || readFully(src, pos, head, CEN_LEN) < CEN_LEN || u32(head, 0) != (CEN_SIG & FULL32)) {
                return Result.no("bad");
            }
            int flags = u16(head, 8), method = u16(head, 10), nameLen = u16(head, 28), extraLen = u16(head, 30), commentLen = u16(head, 32);
            long csize = u32(head, 20), usize = u32(head, 24), offset = u32(head, 42);
            if (nameLen <= MAX_NAME_BYTES) {
                byte[] raw = new byte[nameLen];
                if (readFully(src, pos + CEN_LEN, raw, nameLen) < nameLen) return Result.no("bad");
                boolean zip64 = usize == FULL32 || csize == FULL32 || offset == FULL32;
                keep(names, sizes, raw, flags, method, usize, zip64);
            }
            pos += CEN_LEN + nameLen + extraLen + commentLen;
        }
        return new Result(names, sizes, null);
    }

    // ------------------------------------------------------------------------------------------ local headers

    public static Result local(InputStream in, BooleanSupplier late) throws IOException {
        List<String> names = new ArrayList<>();
        List<Long> sizes = new ArrayList<>();
        byte[] head = new byte[LOC_LEN];
        boolean any = false;
        while (names.size() < MAX_ENTRIES) {
            if (late.getAsBoolean()) return Result.no("timeout");
            int got = fill(in, head, 4);
            long sig = got == 4 ? u32(head, 0) : -1L;
            if (sig == (CEN_SIG & FULL32) || sig == (EOCD_SIG & FULL32)) break;   // the directory: every entry was seen
            if (sig != (LOC_SIG & FULL32) || fill(in, head, 4, LOC_LEN - 4) < LOC_LEN - 4) {
                if (!any) return Result.no("notzip");
                break;   // broken after some entries: judged on those
            }
            any = true;
            int flags = u16(head, 6), method = u16(head, 8), nameLen = u16(head, 26), extraLen = u16(head, 28);
            long csize = u32(head, 18), usize = u32(head, 22);
            if (csize == FULL32 || usize == FULL32) return Result.no("zip64");
            byte[] raw = null;
            if (nameLen <= MAX_NAME_BYTES) {
                raw = new byte[nameLen];
                if (fill(in, raw, nameLen) < nameLen) break;
            } else if (!skip(in, nameLen, late)) break;
            if (!skip(in, extraLen, late)) break;
            boolean streamed = (flags & FLAG_DESCRIPTOR) != 0;
            if (raw != null) keep(names, sizes, raw, flags, method, streamed ? -1L : usize, false);
            if (streamed) break;   // where its data ends is only known by inflating it: stop here, never inflate
            if (!skip(in, csize, late)) break;
        }
        if (late.getAsBoolean()) return Result.no("timeout");
        return new Result(names, sizes, null);
    }

    // ------------------------------------------------------------------------------------------ shared

    private static void keep(List<String> names, List<Long> sizes, byte[] raw, int flags, int method, long usize, boolean zip64) {
        String name = decode(raw, (flags & FLAG_UTF8) != 0);
        if (name.endsWith("/")) return;   // a folder
        if (zip64 || (flags & FLAG_ENCRYPTED) != 0 || (method != STORED && method != DEFLATE)) return;   // the page cannot read it
        names.add(name);
        sizes.add(usize);
    }

    /** As the page: UTF-8 when flagged or plain ASCII, else Korean Windows (CP949), else Latin-1. */
    static String decode(byte[] raw, boolean utf8) {
        boolean ascii = true;
        for (byte b : raw) if ((b & 0x80) != 0) { ascii = false; break; }
        if (utf8 || ascii) return new String(raw, StandardCharsets.UTF_8);
        return new String(raw, KOREAN);
    }

    private static Charset korean() {
        for (String n : new String[] { "x-windows-949", "windows-949", "MS949", "EUC-KR" }) {
            try { if (Charset.isSupported(n)) return Charset.forName(n); } catch (RuntimeException e) { /* next */ }
        }
        return StandardCharsets.ISO_8859_1;
    }

    private static int readFully(Source src, long pos, byte[] buf, int len) throws IOException {
        int got = 0;
        while (got < len) {
            int k = src.read(pos + got, buf, got, len - got);
            if (k <= 0) break;
            got += k;
        }
        return got;
    }

    private static int fill(InputStream in, byte[] buf, int len) throws IOException {
        return fill(in, buf, 0, len);
    }

    private static int fill(InputStream in, byte[] buf, int off, int len) throws IOException {
        int got = 0;
        while (got < len) {
            int k = in.read(buf, off + got, len - got);
            if (k < 0) break;
            got += k;
        }
        return got;
    }

    /** Skips n bytes without looking at them; false when the stream ends first or the deadline passes. */
    private static boolean skip(InputStream in, long n, BooleanSupplier late) throws IOException {
        byte[] one = new byte[8192];
        long left = n;
        while (left > 0) {
            if (late.getAsBoolean()) return false;
            long k = in.skip(left);
            if (k <= 0) {
                int r = in.read(one, 0, (int) Math.min(one.length, left));
                if (r < 0) return false;
                k = r;
            }
            left -= k;
        }
        return true;
    }

    private static int u16(byte[] b, int at) {
        return (b[at] & 0xff) | ((b[at + 1] & 0xff) << 8);
    }

    private static long u32(byte[] b, int at) {
        return ((long) (b[at] & 0xff)) | ((long) (b[at + 1] & 0xff) << 8) | ((long) (b[at + 2] & 0xff) << 16) | ((long) (b[at + 3] & 0xff) << 24);
    }
}
