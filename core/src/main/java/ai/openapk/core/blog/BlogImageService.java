package ai.openapk.core.blog;

import ai.openapk.core.auth.User;
import ai.openapk.core.config.OpenApkProperties;
import ai.openapk.core.projects.storage.ProjectStorage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Images inside blog posts.
 *
 * <p>Storage reuses the project media layout with the POST id in the project
 * slot ({@code users/{author}/projects/{postId}/media/}). Post and project ids
 * are both random UUIDs so they can't collide, and this gets the fs and S3
 * backends, presigning and prefix delete for free instead of a third storage
 * abstraction. Deleting a post calls {@link #deleteAll}.
 *
 * <p>Serving is anonymous and works for drafts too: the filename is a random
 * UUID, so the URL is a capability. That's what lets an {@code <img>} in the
 * editor preview load without an Authorization header, and the image goes
 * public on publish anyway.
 *
 * <p>SVG is refused on purpose: it's a script-capable document, not an image.
 * Type is decided by magic bytes, never by the client's Content-Type.
 */
@Service
public class BlogImageService {

    private static final Logger log = LoggerFactory.getLogger(BlogImageService.class);

    static final long MAX_BYTES = 10L * 1024 * 1024;
    /**
     * Per-post image cap. A long teardown with a screenshot per step fits;
     * the post editor stops being free image hosting.
     */
    static final int MAX_IMAGES_PER_POST = 100;
    private static final Pattern NAME = Pattern.compile("^[0-9a-f-]{36}\\.(png|jpg|gif|webp)$");

    private final ProjectStorage storage;
    private final BlogPostRepository posts;
    private final Duration presignedTtl;

    public BlogImageService(ProjectStorage storage, BlogPostRepository posts, OpenApkProperties props) {
        this.storage = storage;
        this.posts = posts;
        Duration ttl = props.storage() != null ? props.storage().presignedUrlTtl() : null;
        this.presignedTtl = ttl != null ? ttl : Duration.ofMinutes(15);
    }

    public record Uploaded(String url, String filename) {}

    public sealed interface Resolved {
        record Presigned(URI url) implements Resolved {}
        record Local(Path path, String contentType) implements Resolved {}
    }

    public Uploaded upload(User caller, UUID postId, MultipartFile file) {
        BlogPost post = posts.findById(postId)
                .filter(p -> p.getAuthor().getId().equals(caller.getId()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "post not found"));
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "empty file");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "images are limited to 10 MB");
        }
        String ext;
        try (InputStream in = file.getInputStream()) {
            ext = sniff(in.readNBytes(12));
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "unreadable file");
        }
        if (ext == null) {
            throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                    "only PNG, JPEG, GIF or WebP images");
        }

        UUID authorId = post.getAuthor().getId();
        try {
            if (storage.listMedia(authorId, postId).size() >= MAX_IMAGES_PER_POST) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "a post can hold at most " + MAX_IMAGES_PER_POST + " images");
            }
        } catch (IOException e) {
            log.warn("blog image count failed post={}: {}", postId, e.toString());
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "image upload failed");
        }
        String filename = UUID.randomUUID() + "." + ext;
        Path dir = storage.mediaDir(authorId, postId);
        Path target = dir.resolve(filename);
        try {
            // The fs backend's mediaDir() doesn't create the directory (S3's
            // does); MediaService creates it the same way.
            Files.createDirectories(dir);
            file.transferTo(target);
            storage.afterMediaWrite(authorId, postId, filename);
        } catch (IOException e) {
            log.warn("blog image write failed post={} file={}: {}", postId, filename, e.toString());
            try { Files.deleteIfExists(target); } catch (IOException ignored) { }
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "image upload failed");
        }
        log.info("blog image stored post={} file={} bytes={}", postId, filename, file.getSize());
        return new Uploaded(publicPath(postId, filename), filename);
    }

    public Resolved resolve(UUID postId, String filename) {
        if (!NAME.matcher(filename).matches()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "image not found");
        }
        BlogPost post = posts.findById(postId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "image not found"));
        UUID authorId = post.getAuthor().getId();
        URI presigned = storage.presignMedia(authorId, postId, filename, presignedTtl);
        if (presigned != null) return new Resolved.Presigned(presigned);
        Path file = storage.mediaDir(authorId, postId).resolve(filename);
        if (!Files.exists(file)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "image not found");
        }
        return new Resolved.Local(file, contentType(filename));
    }

    /** Remove every image of a post. Best effort — the row is already gone. */
    public void deleteAll(UUID authorId, UUID postId) {
        try {
            storage.deleteProject(authorId, postId);
        } catch (RuntimeException e) {
            log.warn("blog image cleanup failed post={}: {}", postId, e.toString());
        }
    }

    public static String publicPath(UUID postId, String filename) {
        return "/api/community/blog/images/" + postId + "/" + filename;
    }

    /** Visible for testing. Returns the extension to store under, or null. */
    static String sniff(byte[] h) {
        if (h.length >= 8 && (h[0] & 0xff) == 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G') return "png";
        if (h.length >= 3 && (h[0] & 0xff) == 0xFF && (h[1] & 0xff) == 0xD8 && (h[2] & 0xff) == 0xFF) return "jpg";
        if (h.length >= 6 && h[0] == 'G' && h[1] == 'I' && h[2] == 'F' && h[3] == '8') return "gif";
        if (h.length >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P') return "webp";
        return null;
    }

    static String contentType(String filename) {
        if (filename.endsWith(".jpg")) return "image/jpeg";
        if (filename.endsWith(".gif")) return "image/gif";
        if (filename.endsWith(".webp")) return "image/webp";
        return "image/png";
    }
}
