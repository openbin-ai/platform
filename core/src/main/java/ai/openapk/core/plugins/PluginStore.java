package ai.openapk.core.plugins;

import ai.openapk.core.config.OpenApkProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;

/**
 * Where plugin archives and icons live: {@code plugins/<version uuid>/plugin.bar}
 * and {@code .../icon}. Same two backends as {@code CtfBinaryStore}. Names are
 * fixed, so nothing an author wrote ever becomes part of a path.
 */
@Component
public class PluginStore {

    private static final Logger log = LoggerFactory.getLogger(PluginStore.class);
    private static final String BAR = "plugin.bar", ICON = "icon";

    private final S3Client s3;           // null on the fs backend
    private final S3Presigner presigner; // null on the fs backend
    private final String bucket;
    private final String prefix;
    private final Path root;

    public PluginStore(OpenApkProperties props, ObjectProvider<S3Client> s3, ObjectProvider<S3Presigner> presigner) {
        boolean useS3 = "s3".equalsIgnoreCase(props.storage().backend());
        this.s3 = useS3 ? s3.getIfAvailable() : null;
        this.presigner = useS3 ? presigner.getIfAvailable() : null;
        var s3Props = props.storage().s3();
        this.bucket = s3Props == null ? null : s3Props.bucket();
        String p = s3Props == null || s3Props.prefix() == null ? "" : s3Props.prefix();
        if (!p.isEmpty() && !p.endsWith("/")) p += "/";
        this.prefix = p;
        this.root = Path.of(props.workspace().dir()).toAbsolutePath().normalize().resolve("plugins");
    }

    public void store(UUID version, byte[] bar, byte[] icon) throws IOException {
        put(version, BAR, bar);
        if (icon != null) put(version, ICON, icon);
    }

    public byte[] bar(UUID version) throws IOException {
        return get(version, BAR);
    }

    public byte[] icon(UUID version) throws IOException {
        return get(version, ICON);
    }

    public void delete(UUID version) {
        for (String file : new String[] {BAR, ICON}) {
            try {
                if (s3 != null) {
                    s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key(version, file)).build());
                } else {
                    Files.deleteIfExists(path(version, file));
                }
            } catch (Exception e) {
                // A leftover object is a cost, not a correctness problem.
                log.warn("plugin file delete failed for {}/{}: {}", version, file, e.toString());
            }
        }
    }

    /** Presigned download URL on s3; empty on the fs backend (send {@link #bar} instead). */
    public Optional<URI> presign(UUID version, String filename, Duration ttl) {
        if (s3 == null || presigner == null) return Optional.empty();
        var presigned = presigner.presignGetObject(GetObjectPresignRequest.builder()
                .signatureDuration(ttl)
                .getObjectRequest(GetObjectRequest.builder()
                        .bucket(bucket).key(key(version, BAR))
                        .responseContentDisposition("attachment; filename=\"" + filename + "\"")
                        .responseContentType("application/octet-stream")
                        .build())
                .build());
        return Optional.of(URI.create(presigned.url().toString()));
    }

    private void put(UUID version, String file, byte[] data) throws IOException {
        if (s3 != null) {
            s3.putObject(PutObjectRequest.builder().bucket(bucket).key(key(version, file))
                    .contentType("application/octet-stream").build(), RequestBody.fromBytes(data));
            return;
        }
        Files.createDirectories(path(version, file).getParent());
        Files.write(path(version, file), data);
    }

    private byte[] get(UUID version, String file) throws IOException {
        if (s3 != null) {
            return s3.getObjectAsBytes(GetObjectRequest.builder().bucket(bucket).key(key(version, file)).build()).asByteArray();
        }
        return Files.readAllBytes(path(version, file));
    }

    private Path path(UUID version, String file) {
        return root.resolve(version.toString()).resolve(file);
    }

    private String key(UUID version, String file) {
        return prefix + "plugins/" + version + "/" + file;
    }
}
