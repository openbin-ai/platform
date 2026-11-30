package ai.openapk.core.memorymap;

import ai.openapk.core.memorymap.MemoryMapDoc.Region;
import ai.openapk.core.memorymap.MemoryMapDoc.Register;
import ai.openapk.core.memorymap.MemoryMapValidator.InvalidMemoryMap;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MemoryMapValidatorTest {

    private static Region region(String name, String start, long size, Register... regs) {
        return new Region(name, start, size, "peripheral", "rw-", null, List.of(regs));
    }

    private static MemoryMapDoc doc(Region... regions) {
        return new MemoryMapDoc(List.of(regions), "test.svd");
    }

    private static void rejects(MemoryMapDoc d, String messagePart) {
        assertThatThrownBy(() -> MemoryMapValidator.validate(d))
                .isInstanceOf(InvalidMemoryMap.class).hasMessageContaining(messagePart);
    }

    @Test
    void normalizesAndSortsAValidMap() {
        var out = MemoryMapValidator.validate(doc(
                region("RCC", "0x40021000", 0x400,
                        new Register("APB2ENR", 0x18L, 32, "  enable\u0000 clocks "),
                        new Register("CR", 0L, null, null)),
                region("SRAM", "0X20000000", 0x5000)));

        assertThat(out.regions()).extracting(Region::name).containsExactly("SRAM", "RCC");
        assertThat(out.regions().get(0).start()).isEqualTo("0x20000000");
        Region rcc = out.regions().get(1);
        assertThat(rcc.registers()).extracting(Register::name).containsExactly("CR", "APB2ENR");
        assertThat(rcc.registers().get(0).sizeBits()).isEqualTo(32);
        assertThat(rcc.registers().get(1).description()).isEqualTo("enable  clocks");
        assertThat(MemoryMapValidator.registerCount(out)).isEqualTo(2);
    }

    @Test
    void namesMustBeIdentifiersBecauseTheyAreSplicedIntoCode() {
        rejects(doc(region("RCC; drop", "0x40021000", 4)), "name must be letters");
        rejects(doc(region("<img src=x>", "0x40021000", 4)), "name must be letters");
        rejects(doc(region("9lives", "0x40021000", 4)), "name must be letters");
        rejects(doc(region("A".repeat(65), "0x40021000", 4)), "name must be letters");
        rejects(doc(region("RCC", "0x40021000", 8, new Register("a-b", 0L, 32, null))), "name must be letters");
    }

    @Test
    void regionSizeAndAddressSpaceAreBounded() {
        rejects(doc(region("R", "0x0", 0)), "between 1 byte and 4 GiB");
        rejects(doc(region("R", "0x0", (1L << 32) + 1)), "between 1 byte and 4 GiB");
        rejects(doc(region("R", "0xffffffffffffffff", 2)), "past the end");
        rejects(doc(region("R", "40021000", 4)), "hex address");
        rejects(doc(region("R", "0x10000000000000000", 4)), "hex address");
        // The very top of the address space is still usable.
        MemoryMapValidator.validate(doc(region("TOP", "0xfffffffffffffff0", 16)));
    }

    @Test
    void overlapsAndDuplicateNamesAreRejected() {
        rejects(doc(region("A", "0x1000", 0x100), region("B", "0x10ff", 0x10)), "overlap");
        rejects(doc(region("A", "0x1000", 0x100), region("a", "0x2000", 0x10)), "two regions are named");
        // Touching is fine.
        MemoryMapValidator.validate(doc(region("A", "0x1000", 0x100), region("B", "0x1100", 0x10)));
    }

    @Test
    void registersMustFitInsideTheirRegion() {
        rejects(doc(region("R", "0x1000", 8, new Register("X", 8L, 8, null))), "outside the region");
        rejects(doc(region("R", "0x1000", 8, new Register("X", 6L, 32, null))), "outside the region");
        rejects(doc(region("R", "0x1000", 8, new Register("X", -1L, 8, null))), "outside the region");
        rejects(doc(region("R", "0x1000", 8, new Register("X", Long.MAX_VALUE, 64, null))), "outside the region");
        rejects(doc(region("R", "0x1000", 8, new Register("X", 0L, 24, null))), "8, 16, 32 or 64");
        rejects(doc(region("R", "0x1000", 8, new Register("X", 0L, 8, null), new Register("x", 1L, 8, null))),
                "two registers are named");
    }

    @Test
    void countsAreCapped() {
        List<Region> tooMany = new ArrayList<>();
        for (int i = 0; i <= MemoryMapValidator.MAX_REGIONS; i++) {
            tooMany.add(region("R" + i, "0x" + Long.toHexString(0x1000L * (i + 1)), 0x10));
        }
        rejects(new MemoryMapDoc(tooMany, null), "too many regions");

        Register[] regs = new Register[MemoryMapValidator.MAX_REGISTERS_PER_REGION + 1];
        for (int i = 0; i < regs.length; i++) regs[i] = new Register("G" + i, (long) i, 8, null);
        rejects(doc(region("R", "0x1000", 0x10000, regs)), "too many registers");

        // Each region is under its own cap, the total is over.
        int per = MemoryMapValidator.MAX_REGISTERS_PER_REGION;
        int regionsNeeded = MemoryMapValidator.MAX_REGISTERS_TOTAL / per + 1;
        List<Region> many = new ArrayList<>();
        for (int r = 0; r < regionsNeeded; r++) {
            Register[] g = new Register[per];
            for (int i = 0; i < per; i++) g[i] = new Register("G" + i, (long) i, 8, null);
            many.add(region("R" + r, "0x" + Long.toHexString(0x100000L * (r + 1)), 0x10000, g));
        }
        rejects(new MemoryMapDoc(many, null), "too many registers in total");
    }

    @Test
    void unknownKindOrPermissionsAreRejectedAndTextIsClipped() {
        rejects(doc(new Region("R", "0x0", 4L, "flash-ish", "rw-", null, List.of())), "unknown kind");
        rejects(doc(new Region("R", "0x0", 4L, "ram", "rwxs", null, List.of())), "permissions");
        var out = MemoryMapValidator.validate(new MemoryMapDoc(
                List.of(new Region("R", "0x0", 4L, null, null, "d".repeat(500), null)), "s".repeat(500)));
        assertThat(out.regions().get(0).description()).hasSize(MemoryMapValidator.MAX_REGION_DESCRIPTION);
        assertThat(out.regions().get(0).kind()).isEqualTo("other");
        assertThat(out.regions().get(0).perms()).isEqualTo("rw-");
        assertThat(out.source()).hasSize(MemoryMapValidator.MAX_SOURCE);
    }
}
