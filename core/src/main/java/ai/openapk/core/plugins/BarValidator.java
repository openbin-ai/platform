package ai.openapk.core.plugins;

import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Checks a .bar against BINNY's plugin format 1 and extracts what the
 * marketplace shows. The rules mirror internal/plugin in the binny repo; a
 * change there needs the same change here.
 *
 * <p>Being at least as strict as BINNY is a security property, not tidiness.
 * People decide whether to trust a plugin from the permissions on its page,
 * so a manifest the two sides could read differently (a repeated key, or
 * "Permissions" next to "permissions") is refused.
 */
@Component
public class BarValidator {

    static final int MAX_JSON = 256 << 10;
    static final int MAX_README = 64 << 10;
    static final int MAX_ICON = 512 << 10;

    public record Device(String usb, String product, String name) {}
    public record Server(String command, List<String> args) {}
    public record Tool(String name, String access) {}
    public record Agent(String id, String name, String title, String blurb) {}

    /** The manifest as the marketplace stores and shows it. */
    public record Listing(String author, String homepage, String license, String minBinny, List<String> keywords,
                          List<String> platforms, List<String> requires, List<String> permissions,
                          List<Device> devices, Server server, List<Tool> tools, Agent agent) {}

    public record Bar(String id, String name, String version, String description, Listing listing,
                      String readme, byte[] icon, String iconType) {}

    private static final Pattern ID = Pattern.compile("[a-z][a-z0-9-]{1,30}");
    private static final Pattern TOOL = Pattern.compile("[a-z][a-z0-9_]{0,31}");
    private static final Pattern READ_TOOL = Pattern.compile("[a-z][a-z0-9_]{0,63}");
    private static final Pattern USB = Pattern.compile("[0-9a-f]{4}:[0-9a-f]{4}");
    private static final Pattern ACCENT = Pattern.compile("#[0-9A-Fa-f]{6}");
    private static final Pattern KEYWORD = Pattern.compile("[a-z0-9][a-z0-9-]{0,23}");
    private static final Pattern PROGRAM = Pattern.compile("[A-Za-z0-9._+-]{1,64}");
    private static final Pattern ICON_PATH = Pattern.compile("(?i).*\\.(png|jpe?g|gif|webp)");

    private static final Set<String> MANIFEST_KEYS = Set.of("format", "id", "name", "version", "author", "description",
            "icon", "platforms", "requires", "permissions", "devices", "server", "tools",
            "minBinny", "homepage", "license", "keywords");
    private static final Set<String> AGENT_KEYS = Set.of("id", "name", "title", "accent", "blurb", "job", "voice",
            "defaultTask", "readTools");
    private static final Set<String> PLATFORMS = Set.of("linux", "darwin", "windows");
    private static final Set<String> ACCESS = Set.of("read", "write", "transmit");

    private static final JsonMapper STRICT = JsonMapper.builder(
                    tools.jackson.core.json.JsonFactory.builder().enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build())
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    public static boolean validId(String id) {
        return id != null && ID.matcher(id).matches();
    }

    public Bar validate(byte[] data) throws InvalidBarException {
        BarArchive archive = BarArchive.open(data);
        Obj m = json(archive, "plugin.json", MANIFEST_KEYS);
        if (m == null) throw new InvalidBarException("the archive has no plugin.json");

        if (m.integer("format", 0) != 1) throw m.bad("format must be 1");
        String id = m.text("id");
        if (!validId(id)) throw m.bad("id must be 2-31 characters of a-z, 0-9 and -, starting with a letter");
        String name = m.line("name"), version = m.line("version"), description = m.line("description");
        if (name.isEmpty() || version.isEmpty() || description.isEmpty()) {
            throw m.bad("name, version and description are required");
        }
        if (!SemVer.valid(version)) throw m.bad("version must look like 1.2.3 or 1.2.3-beta.1 (at most 40 characters)");
        String minBinny = m.text("minBinny");
        if (!minBinny.isEmpty() && !SemVer.validRelease(minBinny)) throw m.bad("minBinny must look like 1.2.3");
        String homepage = m.line("homepage");
        if (!homepage.isEmpty() && !httpsUrl(homepage)) throw m.bad("homepage must be an https:// address of at most 200 characters");
        String license = m.line("license");
        if (bytes(license) > 60) throw m.bad("license must be at most 60 characters");
        List<String> keywords = m.list("keywords");
        if (keywords.size() > 8 || !keywords.stream().allMatch(k -> KEYWORD.matcher(k).matches())) {
            throw m.bad("keywords must be at most 8 words of a-z, 0-9 and -, up to 24 characters each");
        }
        List<String> platforms = m.list("platforms");
        if (!PLATFORMS.containsAll(platforms)) throw m.bad("platforms may hold linux, darwin and windows");
        List<String> requires = m.list("requires");
        if (!requires.stream().allMatch(r -> PROGRAM.matcher(r).matches())) throw m.bad("requires must list program names");
        List<String> permissions = m.lines("permissions");
        if (permissions.isEmpty()) throw m.bad("permissions must say what the plugin touches");

        Obj s = m.object("server", Set.of("command", "args"));
        String command = s == null ? "" : s.line("command");
        if (command.isEmpty()) throw m.bad("server.command is required");
        if ((command.indexOf('/') >= 0 || command.indexOf('\\') >= 0) && !BarArchive.inside(command)) {
            throw m.bad("server.command must be a program name or a path inside the plugin");
        }
        Server server = new Server(command, s.lines("args"));

        List<Tool> tools = new ArrayList<>();
        JsonNode declared = m.node.get("tools");
        if (declared == null || !declared.isObject() || declared.isEmpty()) throw m.bad("tools must declare at least one tool");
        for (var t : declared.properties()) {
            if (!TOOL.matcher(t.getKey()).matches()) throw m.bad("bad tool name \"" + t.getKey() + "\"");
            Obj spec = m.object(t.getValue(), "tools." + t.getKey(), Set.of("access", "timeoutSec"));
            String access = spec.text("access");
            if (!ACCESS.contains(access)) throw m.bad("tool " + t.getKey() + ": access must be read, write or transmit");
            int timeout = spec.integer("timeoutSec", 0);
            if (timeout < 0 || timeout > 3600) throw m.bad("tool " + t.getKey() + ": timeoutSec must be 0-3600");
            tools.add(new Tool(t.getKey(), access));
        }
        tools.sort(java.util.Comparator.comparing(Tool::name));

        List<Device> devices = new ArrayList<>();
        for (JsonNode n : m.array("devices")) {
            Obj d = m.object(n, "devices", Set.of("usb", "product", "name"));
            String usb = d.text("usb");
            if (!USB.matcher(usb).matches()) throw m.bad("bad device \"" + usb + "\" (usb must look like 0483:5740)");
            devices.add(new Device(usb, d.line("product"), d.line("name")));
        }

        byte[] icon = null;
        String iconType = null, iconPath = m.text("icon");
        if (!iconPath.isEmpty()) {
            if (!ICON_PATH.matcher(iconPath).matches() || !BarArchive.inside(iconPath)) {
                throw m.bad("icon must be a .png, .jpg, .gif or .webp file inside the plugin");
            }
            icon = archive.read(iconPath, MAX_ICON, "plugin.json: the icon is larger than 512 KB");
            if (icon == null) throw m.bad("icon: the archive has no " + iconPath);
            iconType = sniffIcon(icon);
            if (iconType == null) throw m.bad("icon must be a PNG, JPEG, GIF or WebP image");
        }

        String readme = null;
        byte[] raw = archive.read("README.md", MAX_README, "README.md is larger than 64 KB");
        if (raw != null) {
            readme = BarArchive.utf8(raw);
            if (readme == null || readme.indexOf(0) >= 0) throw new InvalidBarException("README.md must be UTF-8 text");
            if (readme.isBlank()) readme = null;
        }

        return new Bar(id, name, version, description,
                new Listing(m.line("author"), blankToNull(homepage), blankToNull(license), blankToNull(minBinny), keywords,
                        platforms, requires, permissions, devices, server, tools, agent(archive)),
                readme, icon, iconType);
    }

    private static Agent agent(BarArchive archive) throws InvalidBarException {
        Obj a = json(archive, "agent.json", AGENT_KEYS);
        if (a == null) return null;
        String id = a.text("id");
        if (!validId(id)) throw a.bad("id must be 2-31 characters of a-z, 0-9 and -, starting with a letter");
        String name = a.line("name"), title = a.line("title"), blurb = a.line("blurb");
        if (name.isEmpty() || title.isEmpty() || blurb.isEmpty() || a.text("job").isEmpty() || a.text("defaultTask").isEmpty()) {
            throw a.bad("name, title, blurb, job and defaultTask are required");
        }
        a.text("voice");
        String accent = a.text("accent");
        if (!accent.isEmpty() && !ACCENT.matcher(accent).matches()) throw a.bad("accent must look like #F5871F");
        if (!a.list("readTools").stream().allMatch(t -> READ_TOOL.matcher(t).matches())) throw a.bad("readTools must list tool names");
        return new Agent(id, name, title, blurb);
    }

    private static Obj json(BarArchive archive, String file, Set<String> keys) throws InvalidBarException {
        byte[] raw = archive.read(file, MAX_JSON, file + " is larger than 256 KB");
        if (raw == null) return null;
        String text = BarArchive.utf8(raw);
        if (text == null || text.startsWith("\ufeff")) throw new InvalidBarException(file + " must be UTF-8 without a byte order mark");
        try {
            return new Obj(file, "", STRICT.readTree(text), keys);
        } catch (JacksonException e) {
            throw new InvalidBarException(file + " isn't valid JSON: " + e.getOriginalMessage());
        }
    }

    /** One JSON object whose every key is known, read without any type coercion. */
    private static final class Obj {

        private final String file;
        private final JsonNode node;

        Obj(String file, String at, JsonNode node, Set<String> keys) throws InvalidBarException {
            this.file = file;
            this.node = node;
            if (!node.isObject()) throw new InvalidBarException(file + ": " + (at.isEmpty() ? "the file" : at) + " must be an object");
            for (String k : node.propertyNames()) {
                if (!keys.contains(k)) {
                    throw new InvalidBarException(file + ": unknown field \"" + at + (at.isEmpty() ? "" : ".") + k + "\"");
                }
            }
        }

        InvalidBarException bad(String why) {
            return new InvalidBarException(file + ": " + why);
        }

        String text(String key) throws InvalidBarException {
            JsonNode n = node.get(key);
            return n == null ? "" : string(n, key);
        }

        /** Text shown to people: one line, at most 400 bytes, nothing that hides or reorders it. */
        String line(String key) throws InvalidBarException {
            return plain(text(key), key);
        }

        List<String> list(String key) throws InvalidBarException {
            List<String> out = new ArrayList<>();
            for (JsonNode n : array(key)) out.add(string(n, key));
            return out;
        }

        List<String> lines(String key) throws InvalidBarException {
            List<String> out = list(key);
            for (String s : out) plain(s, key);
            return out;
        }

        int integer(String key, int def) throws InvalidBarException {
            JsonNode n = node.get(key);
            if (n == null) return def;
            if (!n.isIntegralNumber() || !n.canConvertToInt()) throw bad(key + " must be a whole number");
            return n.intValue();
        }

        Iterable<JsonNode> array(String key) throws InvalidBarException {
            JsonNode n = node.get(key);
            if (n == null) return List.of();
            if (!n.isArray()) throw bad(key + " must be a list");
            return n;
        }

        Obj object(String key, Set<String> known) throws InvalidBarException {
            JsonNode n = node.get(key);
            return n == null ? null : object(n, key, known);
        }

        Obj object(JsonNode n, String where, Set<String> known) throws InvalidBarException {
            return new Obj(file, where, n, known);
        }

        private String string(JsonNode n, String key) throws InvalidBarException {
            if (!n.isString()) throw bad(key + " must be text");
            String s = n.stringValue();
            if (!StandardCharsets.UTF_8.newEncoder().canEncode(s)) throw bad(key + " holds a broken character");
            return s;
        }

        private String plain(String s, String key) throws InvalidBarException {
            if (bytes(s) > 400 || s.chars().anyMatch(BarValidator::hidden)) {
                throw bad(key + " must be a single line of at most 400 characters without control characters");
            }
            return s;
        }
    }

    /** BINNY's sniffIcon. SVG is not an icon here: it can hold scripts. */
    static String sniffIcon(byte[] d) {
        String head = new String(d, 0, Math.min(d.length, 12), StandardCharsets.ISO_8859_1);
        if (head.startsWith("\u0089PNG\r\n\u001a\n")) return "image/png";
        if (head.startsWith("\u00ff\u00d8\u00ff")) return "image/jpeg";
        if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "image/gif";
        if (head.length() == 12 && head.startsWith("RIFF") && head.endsWith("WEBP")) return "image/webp";
        return null;
    }

    private static boolean httpsUrl(String s) {
        if (bytes(s) > 200 || !s.startsWith("https://")) return false;
        try {
            URI u = new URI(s);
            return u.getHost() != null && u.getRawUserInfo() == null;
        } catch (java.net.URISyntaxException e) {
            return false;
        }
    }

    /** Control characters, and those that reorder the text around them. */
    static boolean hidden(int c) {
        return c < 0x20 || (c >= 0x7f && c < 0xa0) || (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069);
    }

    private static int bytes(String s) {
        return s.getBytes(StandardCharsets.UTF_8).length;
    }

    private static String blankToNull(String s) {
        return s.isEmpty() ? null : s;
    }

    static String searchText(Bar b) {
        return (b.id() + " " + b.name() + " " + b.description() + " " + String.join(" ", b.listing().keywords()))
                .toLowerCase(Locale.ROOT);
    }
}
