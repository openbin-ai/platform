package ai.openapk.core.plugins;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BarValidatorTest {

    private final BarValidator validator = new BarValidator();
    private static final String OK = Bars.manifest("demo", "1.0.0");

    private void refused(byte[] bar, String why) {
        assertThatThrownBy(() -> validator.validate(bar)).isInstanceOf(InvalidBarException.class).hasMessageContaining(why);
    }

    private void refusedManifest(String from, String to, String why) {
        assertThat(OK).contains(from);
        refused(Bars.withManifest(OK.replace(from, to)), why);
    }

    @Test
    void readsAGoodPlugin() throws Exception {
        var bar = validator.validate(Bars.bar("demo", "1.0.0-beta.1"));
        assertThat(bar.id()).isEqualTo("demo");
        assertThat(bar.version()).isEqualTo("1.0.0-beta.1");
        assertThat(bar.listing().tools()).extracting(BarValidator.Tool::name).containsExactly("echo", "send");
        assertThat(bar.listing().agent().id()).isEqualTo("demo-hand");
        assertThat(bar.listing().server().args()).containsExactly("${PLUGIN_DIR}/server/server.py");
        assertThat(bar.readme()).startsWith("# Demo");
        assertThat(bar.iconType()).isEqualTo("image/png");
    }

    /** Go's JSON decoder takes the last of two keys and ignores case, so each of these could show one thing and run another. */
    @Test
    void refusesManifestsTwoParsersCouldReadDifferently() {
        refusedManifest("\"format\":1", "\"format\":1,\"permissions\":[\"x\"]", "isn't valid JSON");
        refusedManifest("\"format\":1", "\"format\":1,\"Permissions\":[\"x\"]", "unknown field \"Permissions\"");
        refusedManifest("\"access\":\"read\"", "\"access\":\"read\",\"Access\":\"transmit\"", "unknown field \"tools.echo.Access\"");
        refusedManifest("\"access\":\"read\"", "\"access\":\"read\",\"access\":\"transmit\"", "isn't valid JSON");
        refusedManifest("\"command\":\"python3\"", "\"command\":\"python3\",\"COMMAND\":\"sh\"", "unknown field \"server.COMMAND\"");
        refusedManifest("\"format\":1", "\"format\":1,\"extra\":true", "unknown field \"extra\"");
        refused(Bars.withManifest(OK + "{}"), "isn't valid JSON");
        refused(Bars.withManifest("\ufeff" + OK), "byte order mark");
        refused(Bars.withManifest("[]"), "must be an object");
        refused(Bars.with("agent.json", Bars.utf8("{\"id\":\"ab\",\"id\":\"cd\"}")), "agent.json isn't valid JSON");
    }

    @Test
    void refusesBadFields() {
        refusedManifest("\"format\":1", "\"format\":2", "format must be 1");
        refusedManifest("\"format\":1", "\"format\":1.0", "whole number");
        refusedManifest("\"id\":\"demo\"", "\"id\":\"../x\"", "id must be");
        refusedManifest("\"id\":\"demo\"", "\"id\":null", "id must be text");
        refusedManifest("Demo Device", "Demo\\u202eDevice", "control characters");
        refusedManifest("Demo Device", "Demo\\u001b[2JDevice", "control characters");
        refusedManifest("Demo Device", "é".repeat(201), "at most 400");
        refusedManifest("Demo Device", "x\\ud800", "broken character");
        refusedManifest("[\"Nothing real\"]", "[]", "permissions must say");
        refusedManifest("[\"Nothing real\"]", "\"x\"", "must be a list");
        refusedManifest("https://example.test/x", "http://example.test/x", "homepage");
        refusedManifest("https://example.test/x", "https://good.test@evil.test/", "homepage");
        refusedManifest("\"MIT\"", "\"" + "x".repeat(61) + "\"", "license");
        refusedManifest("[\"radio\"]", "[\"Radio\"]", "keywords");
        refusedManifest("[\"radio\"]", "[\"a\",\"b\",\"c\",\"d\",\"e\",\"f\",\"g\",\"h\",\"i\"]", "keywords");
        refusedManifest("[\"linux\"]", "[\"beos\"]", "platforms");
        refusedManifest("\"requires\":[\"python3\"]", "\"requires\":[\"a b\"]", "requires");
        refusedManifest("0483:5740", "0483:574G", "bad device");
        refusedManifest("\"access\":\"read\"", "\"access\":\"look\"", "access must be");
        refusedManifest("\"timeoutSec\":5", "\"timeoutSec\":3601", "timeoutSec");
        refusedManifest("\"echo\":", "\"Echo\":", "bad tool name");
        refusedManifest("\"command\":\"python3\"", "\"command\":\"../python3\"", "server.command");
        refusedManifest("\"command\":\"python3\"", "\"command\":\"/bin/sh\"", "server.command");
        refusedManifest("\"icon.png\"", "\"missing.png\"", "has no missing.png");
        refusedManifest("\"icon.png\"", "\"README.md\"", "icon must be");
        refusedManifest("\"0.2.0\"", "\"0.2.0-beta\"", "minBinny");
        refused(Bars.with("icon.png", Bars.utf8("<svg onload=alert(1)>")), "icon must be a PNG");
        refused(Bars.with("icon.png", new byte[BarValidator.MAX_ICON + 1]), "512 KB");
        refused(Bars.with("README.md", new byte[] {(byte) 0xff}), "UTF-8");
        refused(Bars.with("README.md", new byte[BarValidator.MAX_README + 1]), "64 KB");
        refused(Bars.with("agent.json", Bars.utf8("""
                {"id":"ab","name":"n","title":"t","blurb":"b","job":"j","defaultTask":"d","readTools":["Bad Tool"]}""")), "readTools");
    }

    @ParameterizedTest
    @ValueSource(strings = {"1.0", "v1.0.0", "1234567890.0.0", "01.0.0", "1.0.0+build", "1.0.0-", "1.0.0-01", "1.0.0-a..b", "1.0.0/../x", "1.0.0-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"})
    void refusesVersionsThatAreNotStrictSemver(String v) {
        assertThat(SemVer.valid(v)).isFalse();
        refused(Bars.bar("demo", v), "version must look like");
    }

    @Test
    void ordersVersionsBySemverPrecedence() {
        List<String> order = List.of("0.9.0", "1.0.0-1", "1.0.0-2", "1.0.0-10", "1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta",
                "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0", "1.2.0", "1.10.0", "999999999.0.0");
        List<String> shuffled = new ArrayList<>(order);
        Collections.reverse(shuffled);
        shuffled.sort(java.util.Comparator.comparing(SemVer::new));
        assertThat(shuffled).isEqualTo(order);
    }

    // ---- hostile archives ----

    @ParameterizedTest
    @ValueSource(strings = {"../evil", "a/../../evil", "/tmp/evil", "..\\evil", "C:evil", "a//b", "./a", "con", "a/NUL.txt", "com1.py",
            "LPT9", "trailing.", "trailing ", "a|b", "what?", "a\u0001b", "a\u001b[2J", "a\u202eb", "a/", "x/../"})
    void refusesPathsThatEscapeOrDontExistEverywhere(String name) {
        if (name.equals("a/")) { // an ordinary folder entry is fine
            assertThat(catchNothing(raw(Map.of(name, "")))).isNull();
            return;
        }
        refused(raw(Map.of(name, "x")), "archive entry");
    }

    private Throwable catchNothing(byte[] bar) {
        try {
            validator.validate(bar);
            return null;
        } catch (InvalidBarException e) {
            return e;
        }
    }

    @Test
    void refusesLinksDuplicatesAndClashes() {
        refused(raw(List.of(new Raw("link", "/etc/passwd", 0120777))), "not a regular file");
        refused(raw(List.of(new Raw("dev", "", 0020666))), "not a regular file");
        refused(raw(List.of(new Raw("a", "1"), new Raw("A", "2"))), "twice");
        refused(raw(List.of(new Raw("PLUGIN.JSON", OK))), "twice");
        refused(raw(List.of(new Raw("a", "1"), new Raw("A/b", "2"))), "both a file and a folder");
        refused(raw(Map.of("x".repeat(201), "1")), "longer than 200");
    }

    @Test
    void countsWhatComesOutNotWhatTheHeaderSays() {
        byte[] bomb = Bars.with("big", new byte[(int) BarArchive.MAX_UNPACKED_BYTES + 1]);
        assertThat(bomb.length).isLessThan(1 << 20);
        refused(bomb, "more than 64 MB");

        Map<String, byte[]> many = new LinkedHashMap<>();
        for (int i = 0; i <= BarArchive.MAX_FILES; i++) many.put("f" + i, new byte[0]);
        refused(Bars.zip(many), "more than 2000 files");
        refused(new byte[BarArchive.MAX_ARCHIVE_BYTES + 1], "larger than 16 MB");
    }

    /** Files a reviewer's unzip and BINNY's reader could disagree about. */
    @Test
    void refusesAmbiguousOrDamagedArchives() {
        byte[] good = raw(List.of(new Raw("extra", "abc")));
        assertThat(catchNothing(good)).isNull();

        byte[] prefixed = new byte[good.length + 4];
        System.arraycopy(good, 0, prefixed, 4, good.length);
        refused(prefixed, "damaged");
        byte[] trailing = java.util.Arrays.copyOf(good, good.length + 1);
        refused(trailing, "not a .bar");
        refused(new byte[0], "not a .bar");
        refused(java.util.Arrays.copyOf(good, good.length / 2), "not a .bar");

        // The local header of plugin.json names another file than the central directory does.
        byte[] renamed = good.clone();
        renamed[30] = 'q';
        refused(renamed, "damaged");
        byte[] corrupt = good.clone();
        corrupt[30 + "plugin.json".length() + 5] ^= 1;
        refused(corrupt, "damaged");
    }

    @Test
    void randomDamageNeverEscapesAsAnotherException() {
        byte[] good = Bars.bar("demo", "1.0.0");
        var rnd = new java.util.Random(7);
        for (int i = 0; i < 20_000; i++) {
            byte[] b = good.clone();
            for (int k = 0; k <= rnd.nextInt(4); k++) b[rnd.nextInt(b.length)] = (byte) rnd.nextInt();
            catchNothing(b); // any exception other than InvalidBarException fails the test
        }
    }

    @ParameterizedTest
    @CsvSource({"openbin,true", "binny-tools,true", "flipper,true", "tigard,true", "flipper-two,false", "binnyx,false"})
    void reservedIds(String id, boolean reserved) {
        assertThat(PluginService.reserved(id)).isEqualTo(reserved);
    }

    // ---- a zip writer that will write anything ----

    record Raw(String name, String body, int mode) {
        Raw(String name, String body) {
            this(name, body, 0100644);
        }
    }

    private static byte[] raw(Map<String, String> extra) {
        return raw(extra.entrySet().stream().map(e -> new Raw(e.getKey(), e.getValue())).toList());
    }

    /** A stored (uncompressed) zip of a valid manifest and icon plus {@code extra}, with Unix modes. */
    private static byte[] raw(List<Raw> extra) {
        List<Raw> all = new ArrayList<>(List.of(new Raw("plugin.json", OK.replace("\"icon\":\"icon.png\",", ""))));
        all.addAll(extra);
        ByteBuffer out = ByteBuffer.allocate(1 << 16).order(ByteOrder.LITTLE_ENDIAN);
        ByteBuffer dir = ByteBuffer.allocate(1 << 16).order(ByteOrder.LITTLE_ENDIAN);
        for (Raw r : all) {
            byte[] name = Bars.utf8(r.name), body = r.body.getBytes(StandardCharsets.UTF_8);
            var crc = new java.util.zip.CRC32();
            crc.update(body);
            int at = out.position();
            out.putInt(0x04034b50).putShort((short) 20).putShort((short) 0x800).putShort((short) 0).putInt(0)
                    .putInt((int) crc.getValue()).putInt(body.length).putInt(body.length)
                    .putShort((short) name.length).putShort((short) 0).put(name).put(body);
            dir.putInt(0x02014b50).putShort((short) (3 << 8 | 20)).putShort((short) 20).putShort((short) 0x800).putShort((short) 0).putInt(0)
                    .putInt((int) crc.getValue()).putInt(body.length).putInt(body.length)
                    .putShort((short) name.length).putShort((short) 0).putShort((short) 0).putShort((short) 0).putShort((short) 0)
                    .putInt(r.mode << 16).putInt(at).put(name);
        }
        int start = out.position();
        out.put(dir.flip());
        out.putInt(0x06054b50).putShort((short) 0).putShort((short) 0).putShort((short) all.size()).putShort((short) all.size())
                .putInt(out.position() - start - 12).putInt(start).putShort((short) 0);
        // size was computed mid-record: fix it from the real positions
        out.putInt(out.position() - 10, out.position() - 22 - start);
        return java.util.Arrays.copyOf(out.array(), out.position());
    }
}
