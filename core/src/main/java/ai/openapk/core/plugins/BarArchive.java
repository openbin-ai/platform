package ai.openapk.core.plugins;

import java.io.ByteArrayOutputStream;
import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;

/**
 * Reads a .bar (a zip) the way BINNY does: through its central directory, and
 * without trusting a single number in it.
 *
 * <p>Hand-written because the review has to see exactly the files BINNY will
 * unpack. {@code java.util.zip} doesn't expose the file type bits (so a
 * symlink looks like a file), and other readers honour extra fields that
 * rename entries. Anything ambiguous between readers is refused instead of
 * interpreted: comments, zip64, encryption, data before or between the
 * records, and a local header that names a different file.
 *
 * <p>Nothing here writes to disk or runs anything.
 */
public final class BarArchive {

    public static final int MAX_ARCHIVE_BYTES = 16 << 20;
    public static final long MAX_UNPACKED_BYTES = 64L << 20;
    public static final int MAX_FILES = 2000;
    static final int MAX_PATH = 200;

    private static final int END_SIG = 0x06054b50, CENTRAL_SIG = 0x02014b50, LOCAL_SIG = 0x04034b50;
    private static final Pattern DEVICE_NAME =
            Pattern.compile("(?i)(con|prn|aux|nul|com[0-9]|lpt[0-9])(\\..*)?");

    /** One regular file. {@code size} is what it really unpacks to. */
    public record Entry(String name, long size, boolean executable, int dataOffset, int packedSize, int method, long crc) {}

    private final byte[] data;
    private final Map<String, Entry> files = new LinkedHashMap<>();

    private BarArchive(byte[] data) {
        this.data = data;
    }

    /** Opens and fully checks an archive, unpacking every file once to count and verify it. */
    public static BarArchive open(byte[] data) throws InvalidBarException {
        if (data.length > MAX_ARCHIVE_BYTES) {
            throw new InvalidBarException("the file is larger than " + (MAX_ARCHIVE_BYTES >> 20) + " MB");
        }
        BarArchive a = new BarArchive(data);
        try {
            a.index();
        } catch (IndexOutOfBoundsException | IllegalArgumentException | BufferUnderflowException e) {
            throw damaged();
        }
        return a;
    }

    public List<Entry> files() {
        return List.copyOf(files.values());
    }

    public boolean has(String name) {
        return files.containsKey(name);
    }

    /** One file's content, or null if the archive has no such file. */
    public byte[] read(String name, int max, String tooBig) throws InvalidBarException {
        Entry e = files.get(name);
        if (e == null) return null;
        if (e.size > max) throw new InvalidBarException(tooBig);
        var out = new ByteArrayOutputStream((int) e.size);
        unpack(e, max, out);
        return out.toByteArray();
    }

    private void index() throws InvalidBarException {
        ByteBuffer b = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
        int end = data.length - 22;
        if (end < 0 || b.getInt(end) != END_SIG || b.getShort(end + 20) != 0) {
            throw new InvalidBarException("this is not a .bar file (build one with `binny plugin pack`)");
        }
        int count = u16(b, end + 10);
        long dirSize = u32(b, end + 12), dirStart = u32(b, end + 16);
        if (u16(b, end + 4) != 0 || u16(b, end + 6) != 0 || u16(b, end + 8) != count || dirStart + dirSize != end) {
            throw damaged();
        }
        if (count > MAX_FILES) throw new InvalidBarException("the archive holds more than " + MAX_FILES + " files");

        int at = (int) dirStart;
        long left = MAX_UNPACKED_BYTES;
        Set<String> seen = new HashSet<>();
        Map<String, String> folders = new HashMap<>();
        for (int i = 0; i < count; i++) {
            if (b.getInt(at) != CENTRAL_SIG) throw damaged();
            int madeBy = u16(b, at + 4) >> 8, flags = u16(b, at + 8), method = u16(b, at + 10);
            long crc = u32(b, at + 16), packed = u32(b, at + 20), size = u32(b, at + 24);
            int nameLen = u16(b, at + 28), extraLen = u16(b, at + 30), commentLen = u16(b, at + 32);
            long attrs = u32(b, at + 38), local = u32(b, at + 42);
            String name = utf8(at + 46, nameLen);
            at += 46 + nameLen + extraLen + commentLen;
            if (at > end) throw damaged();

            boolean folder = name.endsWith("/");
            String path = folder ? name.substring(0, name.length() - 1) : name;
            checkPath(path);
            if ((flags & 1) != 0 || (method != 0 && method != 8)) {
                throw new InvalidBarException("\"" + name + "\" is encrypted or uses a compression BINNY can't read");
            }
            if (folder) {
                if (size != 0) throw damaged();
                continue;
            }
            int type = madeBy == 3 || madeBy == 19 ? (int) (attrs >> 16) & 0170000 : (attrs & 0x10) != 0 ? 0040000 : 0;
            if (type != 0 && type != 0100000) {
                throw new InvalidBarException("\"" + name + "\" is not a regular file (links aren't allowed in a plugin)");
            }
            String key = lower(path);
            if (!seen.add(key)) throw new InvalidBarException("the archive holds \"" + name + "\" twice");
            for (int s = key.indexOf('/'); s >= 0; s = key.indexOf('/', s + 1)) folders.put(key.substring(0, s), name);

            if (local + 30 > dirStart || b.getInt((int) local) != LOCAL_SIG) throw damaged();
            int localName = u16(b, (int) local + 26), localExtra = u16(b, (int) local + 28);
            long start = local + 30 + localName + localExtra;
            if (start + packed > dirStart || !name.equals(utf8((int) local + 30, localName))) throw damaged();
            boolean exec = (madeBy == 3 || madeBy == 19) && ((attrs >> 16) & 0111) != 0;
            Entry e = new Entry(name, size, exec, (int) start, (int) packed, method, crc);
            unpack(e, left, null);
            left -= size;
            files.put(name, e);
        }
        if (at != end) throw damaged();
        for (var f : folders.entrySet()) {
            if (seen.contains(f.getKey())) {
                throw new InvalidBarException("\"" + f.getKey() + "\" is both a file and a folder");
            }
        }
    }

    /** Unpacks one entry, stopping at {@code limit} bytes whatever its header claims. */
    private void unpack(Entry e, long limit, ByteArrayOutputStream out) throws InvalidBarException {
        CRC32 crc = new CRC32();
        long n = 0;
        if (e.method == 0) {
            n = e.packedSize;
            if (n > limit) throw tooLarge();
            crc.update(data, e.dataOffset, e.packedSize);
            if (out != null) out.write(data, e.dataOffset, e.packedSize);
        } else {
            Inflater inf = new Inflater(true);
            try {
                inf.setInput(data, e.dataOffset, e.packedSize);
                byte[] buf = new byte[64 << 10];
                while (!inf.finished()) {
                    int got = inf.inflate(buf);
                    if (got == 0 && !inf.finished()) throw damaged(); // needs more input or a dictionary
                    if ((n += got) > limit) throw tooLarge();
                    crc.update(buf, 0, got);
                    if (out != null) out.write(buf, 0, got);
                }
                if (inf.getRemaining() > 0) throw damaged(); // data nobody would ever see
            } catch (DataFormatException ex) {
                throw damaged();
            } finally {
                inf.end();
            }
        }
        if (n != e.size || crc.getValue() != e.crc) throw damaged();
    }

    /**
     * A clean relative path that means the same file on every system BINNY
     * runs on.
     */
    static void checkPath(String p) throws InvalidBarException {
        if (p.getBytes(StandardCharsets.UTF_8).length > MAX_PATH) {
            throw new InvalidBarException("a path in the archive is longer than " + MAX_PATH + " characters");
        }
        if (!inside(p)) throw new InvalidBarException("archive entry \"" + p + "\" points outside the plugin");
        for (String s : p.split("/", -1)) {
            boolean bad = s.endsWith(".") || s.endsWith(" ") || DEVICE_NAME.matcher(s).matches();
            for (int i = 0; i < s.length() && !bad; i++) {
                char c = s.charAt(i);
                bad = BarValidator.hidden(c) || "<>:\"|?*\\".indexOf(c) >= 0;
            }
            if (bad) throw new InvalidBarException("archive entry \"" + p + "\" has a name that doesn't work on every system");
        }
    }

    /** BINNY's insidePath: relative, slash-separated, already in its simplest form. */
    static boolean inside(String p) {
        if (p.isEmpty() || p.indexOf('\\') >= 0 || p.indexOf(':') >= 0 || p.indexOf(0) >= 0) return false;
        for (String s : p.split("/", -1)) {
            if (s.isEmpty() || s.equals(".") || s.equals("..")) return false;
        }
        return true;
    }

    /** Lower-cases one code point at a time, as Go does (Java's String version can change the length). */
    private static String lower(String s) {
        return s.codePoints().map(Character::toLowerCase)
                .collect(StringBuilder::new, StringBuilder::appendCodePoint, StringBuilder::append).toString();
    }

    private String utf8(int at, int len) throws InvalidBarException {
        String s = utf8(Arrays.copyOfRange(data, at, at + len));
        if (at + len > data.length || s == null) throw new InvalidBarException("a file name in the archive isn't UTF-8");
        return s;
    }

    /** Strict decoding: null for bytes that aren't UTF-8. */
    static String utf8(byte[] bytes) {
        try {
            return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException e) {
            return null;
        }
    }

    private static int u16(ByteBuffer b, int at) {
        return b.getShort(at) & 0xffff;
    }

    private static long u32(ByteBuffer b, int at) {
        return b.getInt(at) & 0xffffffffL;
    }

    private static InvalidBarException damaged() {
        return new InvalidBarException("the archive is damaged or unusual; rebuild it with `binny plugin pack`");
    }

    private static InvalidBarException tooLarge() {
        return new InvalidBarException("the archive unpacks to more than " + (MAX_UNPACKED_BYTES >> 20) + " MB");
    }
}
