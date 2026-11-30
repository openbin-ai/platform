package ai.openapk.core.projects;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.zip.GZIPOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class UploadLimitsTest {

    private static Path gzipOfZeros(Path dir, long bytes) throws IOException {
        Path f = dir.resolve("z-" + bytes + ".gz");
        byte[] chunk = new byte[1 << 16];
        try (OutputStream out = new GZIPOutputStream(Files.newOutputStream(f))) {
            for (long left = bytes; left > 0; left -= chunk.length) {
                out.write(chunk, 0, (int) Math.min(chunk.length, left));
            }
        }
        return f;
    }

    @Test
    void aSmallFileThatExpandsPastTheCapIsRefused(@TempDir Path dir) throws IOException {
        // 64 MB of zeros compresses to well under 100 KB: the shape of a bomb.
        Path bomb = gzipOfZeros(dir, 64L << 20);
        assertThat(Files.size(bomb)).isLessThan(200_000);

        assertThatThrownBy(() -> UploadLimits.requireUncompressedWithin(bomb, 16L << 20))
                .isInstanceOf(IOException.class).hasMessageContaining("expands to more than 16 MB");
        assertThatCode(() -> UploadLimits.requireUncompressedWithin(bomb, 64L << 20)).doesNotThrowAnyException();
    }

    @Test
    void aFileThatIsNotGzipIsAnErrorNotAPass(@TempDir Path dir) throws IOException {
        Path junk = dir.resolve("junk.gz");
        Files.writeString(junk, "not gzip at all");
        assertThatThrownBy(() -> UploadLimits.requireUncompressedWithin(junk, 1 << 20)).isInstanceOf(IOException.class);
    }

    @Test
    void theMultipartCapsInTheConfigMatchTheseLimits() throws IOException {
        // The yml caps are what Spring enforces before our code runs. If they
        // drift below these, large-but-allowed uploads 413 again.
        String yml = Files.readString(Path.of("src/main/resources/application.yml"));
        assertThat(yml).contains("max-file-size: " + UploadLimits.MAX_TREE_BYTES / (1024 * 1024) + "MB");
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("max-request-size: (\\d+)MB").matcher(yml);
        assertThat(m.find()).isTrue();
        long requestCap = Long.parseLong(m.group(1)) * 1024 * 1024;
        assertThat(requestCap).isGreaterThan(UploadLimits.MAX_TREE_BYTES + UploadLimits.MAX_FILE_BYTES);
    }
}
