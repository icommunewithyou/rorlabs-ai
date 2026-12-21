package ai.rorlabs.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.function.BooleanSupplier;

/**
 * Entry names of a shared ZIP without inflating anything (ZipNames): the central directory when the file can be read at
 * any position, else the local headers one after another. Every ZIP here is built byte by byte in the test.
 */
public class ZipNamesTest {

    private static final BooleanSupplier NEVER = () -> false;

    // ------------------------------------------------------------------------------------------ central directory

    @Test
    public void central_listsNamesAndRealSizes() throws IOException {
        byte[] zip = new Zip().add("_chat.txt", 587, 300).add("00000012-PHOTO.jpg", 30000, 29000).build("");
        ZipNames.Result r = ZipNames.central(source(zip), NEVER);
        assertNull(r.refused);
        assertEquals(Arrays.asList("_chat.txt", "00000012-PHOTO.jpg"), r.names);
        assertEquals(Arrays.asList(587L, 30000L), r.sizes);
    }

    @Test
    public void central_aBombIsListedInstantlyWithItsDeclaredSize() throws IOException {
        // 1 KB of compressed bytes that say they inflate to 4 GB - 2: nothing is inflated, the size is what the directory says
        byte[] zip = new Zip().add("user_data_tiktok.json", 0xFFFFFFFEL, 1024).build("");
        long t0 = System.nanoTime();
        ZipNames.Result r = ZipNames.central(source(zip), NEVER);
        assertTrue("instant", System.nanoTime() - t0 < 500_000_000L);
        assertEquals(Arrays.asList("user_data_tiktok.json"), r.names);
        assertEquals(0xFFFFFFFEL, (long) r.sizes.get(0));
        assertNull("over 64 MB: skipped like the page", ShareSniff.detectZip("data.zip", r.names, r.sizes));
    }

    @Test
    public void central_findsTheEndRecordBehindAComment() throws IOException {
        char[] c = new char[60000];
        Arrays.fill(c, 'x');
        byte[] zip = new Zip().add("user_data.json", 10, 10).build(new String(c));
        assertEquals(Arrays.asList("user_data.json"), ZipNames.central(source(zip), NEVER).names);
    }

    @Test
    public void central_skipsLongNamesFoldersEncryptedAndOtherMethods() throws IOException {
        char[] longName = new char[1100];
        Arrays.fill(longName, 'a');
        byte[] zip = new Zip()
            .add(new String(longName) + ".txt", 5, 5)
            .add("folder/", 0, 0)
            .entry("secret/user_data.json", 10, 10, 0x1, 8)
            .entry("bzip/user_data.json", 10, 10, 0, 12)
            .add("ok.txt", 5, 5)
            .build("");
        assertEquals(Arrays.asList("ok.txt"), ZipNames.central(source(zip), NEVER).names);
    }

    @Test
    public void central_refusesZip64LikeThePage() throws IOException {
        byte[] zip = new Zip().add("a.txt", 5, 5).build("");
        int eocd = zip.length - 22;
        zip[eocd + 10] = (byte) 0xff;   // entry count 0xFFFF
        zip[eocd + 11] = (byte) 0xff;
        assertEquals("zip64", ZipNames.central(source(zip), NEVER).refused);
    }

    @Test
    public void central_notAZipAndABrokenDirectory() throws IOException {
        assertEquals("notzip", ZipNames.central(source("just some text, no zip here".getBytes(StandardCharsets.US_ASCII)), NEVER).refused);
        byte[] zip = new Zip().add("a.txt", 5, 5).build("");
        int eocd = zip.length - 22;
        zip[eocd + 16] = (byte) 0xf0;   // central directory offset past the end
        zip[eocd + 17] = (byte) 0xf0;
        assertEquals("bad", ZipNames.central(source(zip), NEVER).refused);
    }

    @Test
    public void central_decodesNamesAsThePageDoes() throws IOException {
        Charset kr = Charset.forName("EUC-KR");
        byte[] zip = new Zip()
            .raw("카카오톡 대화.txt".getBytes(StandardCharsets.UTF_8), 0x800, 0, 5, 5)
            .raw("유튜브/댓글.csv".getBytes(kr), 0, 0, 5, 5)
            .build("");
        assertEquals(Arrays.asList("카카오톡 대화.txt", "유튜브/댓글.csv"), ZipNames.central(source(zip), NEVER).names);
    }

    @Test
    public void central_stopsAtTheDeadline() throws IOException {
        byte[] zip = new Zip().add("a.txt", 5, 5).add("b.txt", 5, 5).build("");
        assertEquals("timeout", ZipNames.central(source(zip), () -> true).refused);
    }

    // ------------------------------------------------------------------------------------------ local headers (no seeking)

    @Test
    public void local_listsNamesSkippingCompressedBytesWithoutInflating() throws IOException {
        byte[] zip = new Zip().add("_chat.txt", 587, 300).add("user_data_tiktok.json", 0xFFFFFFFEL, 1024).build("");
        ZipNames.Result r = ZipNames.local(new ByteArrayInputStream(zip), NEVER);
        assertNull(r.refused);
        assertEquals(Arrays.asList("_chat.txt", "user_data_tiktok.json"), r.names);
        assertEquals(Arrays.asList(587L, 0xFFFFFFFEL), r.sizes);
    }

    @Test
    public void local_stopsAtADeflatedEntryWithADataDescriptor() throws IOException {
        byte[] zip = new Zip().add("a.txt", 5, 5).descriptor("b.txt", 40).add("c.txt", 5, 5).build("");
        CountingStream in = new CountingStream(zip);
        ZipNames.Result r = ZipNames.local(in, NEVER);
        assertEquals("its name is known, then the scan stops", Arrays.asList("a.txt", "b.txt"), r.names);
        assertEquals(-1L, (long) r.sizes.get(1));
        assertTrue("nothing past that header is read", in.read < zip.length - 40);
    }

    @Test
    public void local_skipsLongNamesAndRefusesZip64() throws IOException {
        char[] longName = new char[1100];
        Arrays.fill(longName, 'a');
        byte[] zip = new Zip().add(new String(longName), 5, 5).add("ok.txt", 5, 5).build("");
        assertEquals(Arrays.asList("ok.txt"), ZipNames.local(new ByteArrayInputStream(zip), NEVER).names);
        byte[] z64 = new Zip().entry("big.json", 0xFFFFFFFFL, 0xFFFFFFFFL, 0, 8).build("");
        assertEquals("zip64", ZipNames.local(new ByteArrayInputStream(z64), NEVER).refused);
    }

    @Test
    public void local_notAZipAndTheDeadline() throws IOException {
        assertEquals("notzip", ZipNames.local(new ByteArrayInputStream("hello world, plain text".getBytes(StandardCharsets.US_ASCII)), NEVER).refused);
        byte[] zip = new Zip().add("a.txt", 5, 5).build("");
        assertEquals("timeout", ZipNames.local(new ByteArrayInputStream(zip), () -> true).refused);
    }

    // ------------------------------------------------------------------------------------------ helpers

    private static ZipNames.Source source(byte[] b) {
        return new ZipNames.Source() {
            @Override public long size() { return b.length; }
            @Override public int read(long pos, byte[] buf, int off, int len) {
                if (pos >= b.length) return -1;
                int n = (int) Math.min(len, b.length - pos);
                System.arraycopy(b, (int) pos, buf, off, n);
                return n;
            }
        };
    }

    private static final class CountingStream extends InputStream {
        private final byte[] b;
        int read;
        CountingStream(byte[] b) { this.b = b; }
        @Override public int read() { return read < b.length ? b[read++] & 0xff : -1; }
    }

    /** A ZIP written by hand: local header + compressed bytes (zeros) per entry, then the central directory and the end record. */
    private static final class Zip {
        private final ByteArrayOutputStream body = new ByteArrayOutputStream();
        private final ByteArrayOutputStream cen = new ByteArrayOutputStream();
        private int count;

        Zip add(String name, long size, long csize) { return entry(name, size, csize, 0x800, 8); }

        Zip entry(String name, long size, long csize, int flags, int method) {
            return raw(name.getBytes(StandardCharsets.UTF_8), flags | 0x800, method, size, csize);
        }

        Zip raw(byte[] name, int flags, int method, long size, long csize) {
            int offset = body.size();
            header(body, 0x04034b50, flags, method, size, csize, name, false, 0);
            long data = csize == 0xFFFFFFFFL ? 16 : csize;
            body.write(new byte[(int) data], 0, (int) data);
            header(cen, 0x02014b50, flags, method, size, csize, name, true, offset);
            count++;
            return this;
        }

        /** A deflated entry written as a stream: sizes 0 in the local header, the real ones in a descriptor after the data. */
        Zip descriptor(String name, int csize) {
            byte[] n = name.getBytes(StandardCharsets.UTF_8);
            int offset = body.size();
            header(body, 0x04034b50, 0x808, 8, 0, 0, n, false, 0);
            body.write(new byte[csize], 0, csize);
            le(body, 0x08074b50, 4); le(body, 0, 4); le(body, csize, 4); le(body, 99, 4);
            header(cen, 0x02014b50, 0x808, 8, 99, csize, n, true, offset);
            count++;
            return this;
        }

        byte[] build(String comment) {
            byte[] c = comment.getBytes(StandardCharsets.US_ASCII);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            int cdOffset = body.size();
            out.write(body.toByteArray(), 0, body.size());
            out.write(cen.toByteArray(), 0, cen.size());
            le(out, 0x06054b50, 4); le(out, 0, 2); le(out, 0, 2); le(out, count, 2); le(out, count, 2);
            le(out, cen.size(), 4); le(out, cdOffset, 4); le(out, c.length, 2);
            out.write(c, 0, c.length);
            return out.toByteArray();
        }

        private static void header(ByteArrayOutputStream o, int sig, int flags, int method, long size, long csize, byte[] name, boolean central, int offset) {
            le(o, sig, 4);
            if (central) le(o, 20, 2);   // made by
            le(o, 20, 2); le(o, flags, 2); le(o, method, 2); le(o, 0, 2); le(o, 0, 2); le(o, 0, 4);
            le(o, csize, 4); le(o, size, 4); le(o, name.length, 2); le(o, 0, 2);
            if (central) { le(o, 0, 2); le(o, 0, 2); le(o, 0, 2); le(o, 0, 4); le(o, offset, 4); }
            o.write(name, 0, name.length);
        }

        private static void le(ByteArrayOutputStream o, long v, int n) {
            for (int i = 0; i < n; i++) o.write((int) (v >>> (8 * i)) & 0xff);
        }
    }
}
