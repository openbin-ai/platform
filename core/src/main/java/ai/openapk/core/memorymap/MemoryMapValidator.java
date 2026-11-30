package ai.openapk.core.memorymap;

import ai.openapk.core.memorymap.MemoryMapDoc.Region;
import ai.openapk.core.memorymap.MemoryMapDoc.Register;

import java.math.BigInteger;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Checks and normalizes a memory map before it is stored. Every bound here
 * exists so one project's map cannot grow without limit or carry text that
 * is unsafe to splice into displayed code:
 *
 * <ul>
 *   <li>counts are capped (regions, registers per region, registers total);</li>
 *   <li>names must be C identifiers, because the workspace substitutes them
 *       into pseudocode;</li>
 *   <li>a region is at most 4 GiB and must fit in the 64-bit address space;</li>
 *   <li>regions may not overlap, registers must lie inside their region.</li>
 * </ul>
 *
 * Pure and static so the limits are unit-testable without Spring.
 */
public final class MemoryMapValidator {

    public static final int MAX_REGIONS = 512;
    public static final int MAX_REGISTERS_PER_REGION = 2048;
    public static final int MAX_REGISTERS_TOTAL = 8192;
    public static final long MAX_REGION_SIZE = 1L << 32;
    public static final int MAX_NAME = 64;
    public static final int MAX_REGION_DESCRIPTION = 200;
    public static final int MAX_REGISTER_DESCRIPTION = 120;
    public static final int MAX_SOURCE = 120;

    private static final Pattern IDENT = Pattern.compile("[A-Za-z_][A-Za-z0-9_]{0," + (MAX_NAME - 1) + "}");
    private static final Pattern HEX = Pattern.compile("0[xX][0-9a-fA-F]{1,16}");
    private static final Pattern PERMS = Pattern.compile("[r-][w-][x-]");
    private static final Set<String> KINDS = Set.of("peripheral", "ram", "rom", "other");
    private static final Set<Integer> WIDTHS = Set.of(8, 16, 32, 64);
    private static final BigInteger ADDRESS_SPACE = BigInteger.ONE.shiftLeft(64);

    private MemoryMapValidator() {}

    /** Thrown with a message that names the offending item; safe to show the user. */
    public static final class InvalidMemoryMap extends RuntimeException {
        public InvalidMemoryMap(String message) { super(message); }
    }

    public static MemoryMapDoc validate(MemoryMapDoc in) {
        if (in == null || in.regions() == null) throw new InvalidMemoryMap("regions is required");
        if (in.regions().size() > MAX_REGIONS) {
            throw new InvalidMemoryMap("too many regions: " + in.regions().size() + " (limit " + MAX_REGIONS + ")");
        }

        List<Region> out = new ArrayList<>(in.regions().size());
        List<BigInteger[]> spans = new ArrayList<>(in.regions().size());
        Set<String> names = new HashSet<>();
        int registersTotal = 0;

        for (int i = 0; i < in.regions().size(); i++) {
            Region r = in.regions().get(i);
            String where = "region " + (i + 1);
            if (r == null) throw new InvalidMemoryMap(where + " is empty");
            String name = ident(r.name(), where + " name");
            where = "region " + name;
            if (!names.add(name.toLowerCase(Locale.ROOT))) {
                throw new InvalidMemoryMap("two regions are named " + name);
            }
            if (r.start() == null || !HEX.matcher(r.start()).matches()) {
                throw new InvalidMemoryMap(where + ": start must be a hex address like 0x40000000");
            }
            BigInteger start = new BigInteger(r.start().substring(2), 16);
            long size = r.size() == null ? 0 : r.size();
            if (size < 1 || size > MAX_REGION_SIZE) {
                throw new InvalidMemoryMap(where + ": size must be between 1 byte and 4 GiB");
            }
            BigInteger end = start.add(BigInteger.valueOf(size));
            if (end.compareTo(ADDRESS_SPACE) > 0) {
                throw new InvalidMemoryMap(where + ": extends past the end of the 64-bit address space");
            }
            String kind = r.kind() == null ? "other" : r.kind().toLowerCase(Locale.ROOT);
            if (!KINDS.contains(kind)) throw new InvalidMemoryMap(where + ": unknown kind " + clip(r.kind(), 20));
            String perms = r.perms() == null ? "rw-" : r.perms();
            if (!PERMS.matcher(perms).matches()) {
                throw new InvalidMemoryMap(where + ": permissions must look like rw- or r-x");
            }

            List<Register> regs = r.registers() == null ? List.of() : r.registers();
            if (regs.size() > MAX_REGISTERS_PER_REGION) {
                throw new InvalidMemoryMap(where + ": too many registers: " + regs.size()
                        + " (limit " + MAX_REGISTERS_PER_REGION + " per region)");
            }
            registersTotal += regs.size();
            if (registersTotal > MAX_REGISTERS_TOTAL) {
                throw new InvalidMemoryMap("too many registers in total (limit " + MAX_REGISTERS_TOTAL + ")");
            }
            List<Register> regsOut = new ArrayList<>(regs.size());
            Set<String> regNames = new HashSet<>();
            for (int j = 0; j < regs.size(); j++) {
                Register g = regs.get(j);
                if (g == null) throw new InvalidMemoryMap(where + ": register " + (j + 1) + " is empty");
                String gName = ident(g.name(), where + " register " + (j + 1) + " name");
                if (!regNames.add(gName.toLowerCase(Locale.ROOT))) {
                    throw new InvalidMemoryMap(where + ": two registers are named " + gName);
                }
                int bits = g.sizeBits() == null ? 32 : g.sizeBits();
                if (!WIDTHS.contains(bits)) {
                    throw new InvalidMemoryMap(where + "." + gName + ": width must be 8, 16, 32 or 64 bits");
                }
                long offset = g.offset() == null ? -1 : g.offset();
                // Written as a subtraction: offset + width could overflow a long.
                if (offset < 0 || offset > size - bits / 8) {
                    throw new InvalidMemoryMap(where + "." + gName + ": lies outside the region");
                }
                regsOut.add(new Register(gName, offset, bits, text(g.description(), MAX_REGISTER_DESCRIPTION)));
            }
            regsOut.sort(Comparator.comparingLong(Register::offset));

            spans.add(new BigInteger[]{start, end});
            out.add(new Region(name, "0x" + start.toString(16), size, kind, perms,
                    text(r.description(), MAX_REGION_DESCRIPTION), regsOut));
        }

        // Overlap check on the sorted spans: adjacent comparison is enough.
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < out.size(); i++) order.add(i);
        order.sort(Comparator.comparing(i -> spans.get(i)[0]));
        for (int k = 1; k < order.size(); k++) {
            int a = order.get(k - 1), b = order.get(k);
            if (spans.get(a)[1].compareTo(spans.get(b)[0]) > 0) {
                throw new InvalidMemoryMap("regions " + out.get(a).name() + " and " + out.get(b).name() + " overlap");
            }
        }
        List<Region> sorted = new ArrayList<>(out.size());
        for (int i : order) sorted.add(out.get(i));

        return new MemoryMapDoc(sorted, text(in.source(), MAX_SOURCE));
    }

    public static int registerCount(MemoryMapDoc doc) {
        int n = 0;
        for (Region r : doc.regions()) n += r.registers().size();
        return n;
    }

    private static String ident(String s, String what) {
        if (s == null || !IDENT.matcher(s).matches()) {
            throw new InvalidMemoryMap(what + " must be letters, digits and underscores, at most "
                    + MAX_NAME + " characters, not starting with a digit");
        }
        return s;
    }

    /** Free text: control characters out, length capped, blank becomes null. */
    private static String text(String s, int max) {
        if (s == null) return null;
        String t = s.replaceAll("\\p{Cntrl}", " ").trim();
        if (t.isEmpty()) return null;
        return t.length() <= max ? t : t.substring(0, max);
    }

    private static String clip(String s, int max) {
        String t = s.replaceAll("\\p{Cntrl}", " ");
        return t.length() <= max ? t : t.substring(0, max);
    }
}
