package ai.openapk.core.plugins;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Builds .bar files for tests. */
final class Bars {

    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n', 0, 0, 0, 0};

    private Bars() {}

    static String manifest(String id, String version) {
        return """
                {"format":1,"id":"%s","name":"Demo Device","version":"%s","author":"tests","description":"A fake 100%% device.",
                 "permissions":["Nothing real"],"keywords":["radio"],"platforms":["linux"],"icon":"icon.png","homepage":"https://example.test/x",
                 "devices":[{"usb":"0483:5740","name":"Thing"}],"requires":["python3"],"minBinny":"0.2.0","license":"MIT",
                 "server":{"command":"python3","args":["${PLUGIN_DIR}/server/server.py"]},
                 "tools":{"send":{"access":"transmit"},"echo":{"access":"read","timeoutSec":5}}}""".formatted(id, version);
    }

    static Map<String, byte[]> files(String id, String version) {
        Map<String, byte[]> f = new LinkedHashMap<>();
        f.put("plugin.json", utf8(manifest(id, version)));
        f.put("README.md", utf8("# Demo\n\nHello."));
        f.put("icon.png", PNG);
        f.put("server/server.py", utf8("print('hi')\n"));
        f.put("agent.json", utf8("""
                {"id":"demo-hand","name":"Demo","title":"Tester","blurb":"tests.","job":"Test.","defaultTask":"Test.","readTools":["search"]}"""));
        return f;
    }

    static byte[] bar(String id, String version) {
        return zip(files(id, version));
    }

    static byte[] withManifest(String json) {
        var f = files("demo", "1.0.0");
        f.put("plugin.json", utf8(json));
        return zip(f);
    }

    static byte[] with(String name, byte[] content) {
        var f = files("demo", "1.0.0");
        f.put(name, content);
        return zip(f);
    }

    static byte[] zip(Map<String, byte[]> files) {
        try {
            var out = new ByteArrayOutputStream();
            try (var z = new ZipOutputStream(out)) {
                for (var f : files.entrySet()) {
                    z.putNextEntry(new ZipEntry(f.getKey()));
                    z.write(f.getValue());
                    z.closeEntry();
                }
            }
            return out.toByteArray();
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
    }

    static byte[] utf8(String s) {
        return s.getBytes(StandardCharsets.UTF_8);
    }
}
