package ai.openapk.core.projects;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.zip.GZIPInputStream;

/**
 * Size limits for project uploads, in one place.
 *
 * <p>The CLI's APK flow posts two parts in one request: the APK, and the
 * locally decompiled tree as a tar.gz. The tree is the bigger of the two: it
 * holds every resource from the APK (already compressed, so they do not
 * shrink) plus the decompiled sources. Measured on real apps it lands around
 * 1.5x the APK. So "APKs up to 200 MB" needs a tree limit well above 200 MB,
 * and the multipart caps in application.yml are set from these numbers:
 * {@code max-file-size} = {@link #MAX_TREE_BYTES}, {@code max-request-size}
 * = tree + APK + slack. Change them together.
 *
 * <p>Because the multipart cap now has to admit the tree, it no longer
 * protects the other parts by itself. Every multipart endpoint checks its
 * own part sizes explicitly; the project upload does so against these.
 */
public final class UploadLimits {

    private static final long MB = 1024L * 1024;

    /** Largest APK / XAPK / binary accepted as the {@code file} part. */
    public static final long MAX_FILE_BYTES = 200 * MB;

    /** Largest decompiled-tree tar.gz accepted as the {@code decompiledTree} part. */
    public static final long MAX_TREE_BYTES = 700 * MB;

    /**
     * Largest tree once decompressed. A real tree for a 200 MB APK is around
     * 600-700 MB; this leaves several times that, while stopping an archive
     * of zeros from filling the disk it is extracted to.
     */
    public static final long MAX_TREE_UNCOMPRESSED_BYTES = 4096 * MB;

    /** Most files + directories in a tree. The largest real tree seen is under 100k. */
    public static final int MAX_TREE_ENTRIES = 600_000;

    private UploadLimits() {}

    public static String mb(long bytes) {
        return (bytes / MB) + " MB";
    }

    /**
     * Fails if {@code gz} decompresses to more than {@code cap} bytes. Reads
     * the stream and discards it, stopping the moment the cap is passed, so
     * a compression bomb costs at most {@code cap} bytes of CPU work and no
     * disk at all. Run this BEFORE handing the archive to {@code tar}.
     */
    public static void requireUncompressedWithin(Path gz, long cap) throws IOException {
        byte[] buf = new byte[1 << 16];
        long total = 0;
        try (InputStream in = new GZIPInputStream(Files.newInputStream(gz), 1 << 16)) {
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > cap) {
                    throw new IOException("decompiled tree archive rejected: expands to more than " + mb(cap));
                }
            }
        }
    }
}
