package ai.openapk.core.memorymap;

import java.util.List;

/**
 * Wire + storage shape of a project's memory map. Addresses are hex strings
 * ("0x40021000"): they are 64-bit, and a JSON number loses precision past
 * 2^53 in the browser. Sizes and offsets are capped at 4 GiB, so they fit a
 * JSON number safely.
 */
public record MemoryMapDoc(List<Region> regions, String source) {

    public record Region(String name, String start, Long size, String kind, String perms,
                         String description, List<Register> registers) {}

    public record Register(String name, Long offset, Integer sizeBits, String description) {}

    public static MemoryMapDoc empty() {
        return new MemoryMapDoc(List.of(), null);
    }
}
