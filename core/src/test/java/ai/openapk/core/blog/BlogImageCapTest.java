package ai.openapk.core.blog;

import ai.openapk.core.auth.User;
import ai.openapk.core.config.OpenApkProperties;
import ai.openapk.core.projects.storage.FilesystemProjectStorage;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Upload path on the fs backend: type sniffing, ownership, and the per-post cap. */
class BlogImageCapTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};

    @TempDir Path ws;

    private BlogImageService service(BlogPostRepository repo) {
        OpenApkProperties props = mock(OpenApkProperties.class, RETURNS_DEEP_STUBS);
        when(props.workspace().dir()).thenReturn(ws.toString());
        when(props.storage()).thenReturn(null);
        return new BlogImageService(new FilesystemProjectStorage(props), repo, props);
    }

    private static BlogPost postBy(User author) {
        BlogPost p = new BlogPost();
        p.setId(UUID.randomUUID());
        p.setAuthor(author);
        return p;
    }

    private static User user() {
        User u = new User();
        u.setId(UUID.randomUUID());
        return u;
    }

    @Test
    void storesAnImageAndReturnsItsPublicPath() {
        User alice = user();
        BlogPost post = postBy(alice);
        BlogPostRepository repo = mock(BlogPostRepository.class);
        when(repo.findById(post.getId())).thenReturn(Optional.of(post));

        var up = service(repo).upload(alice, post.getId(), new MockMultipartFile("file", "a.png", "image/png", PNG));
        assertTrue(up.url().startsWith("/api/community/blog/images/" + post.getId() + "/"));
        assertTrue(up.filename().endsWith(".png"));
    }

    @Test
    void someoneElsesPostIsNotFound() {
        BlogPost post = postBy(user());
        BlogPostRepository repo = mock(BlogPostRepository.class);
        when(repo.findById(post.getId())).thenReturn(Optional.of(post));

        var e = assertThrows(ResponseStatusException.class, () ->
                service(repo).upload(user(), post.getId(), new MockMultipartFile("file", "a.png", "image/png", PNG)));
        assertEquals(HttpStatus.NOT_FOUND, e.getStatusCode());
    }

    @Test
    void refusesAnythingPastTheCap() throws Exception {
        User alice = user();
        BlogPost post = postBy(alice);
        BlogPostRepository repo = mock(BlogPostRepository.class);
        when(repo.findById(post.getId())).thenReturn(Optional.of(post));
        BlogImageService svc = service(repo);

        Path media = ws.resolve("users").resolve(alice.getId().toString())
                .resolve("projects").resolve(post.getId().toString()).resolve("media");
        Files.createDirectories(media);
        for (int i = 0; i < BlogImageService.MAX_IMAGES_PER_POST; i++) {
            Files.write(media.resolve(UUID.randomUUID() + (i % 2 == 0 ? ".png" : ".jpg")), PNG);
        }
        var e = assertThrows(ResponseStatusException.class, () ->
                svc.upload(alice, post.getId(), new MockMultipartFile("file", "a.png", "image/png", PNG)));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, e.getStatusCode());
    }

    @Test
    void anSvgIsRefusedWhateverItClaimsToBe() {
        User alice = user();
        BlogPost post = postBy(alice);
        BlogPostRepository repo = mock(BlogPostRepository.class);
        when(repo.findById(post.getId())).thenReturn(Optional.of(post));

        var e = assertThrows(ResponseStatusException.class, () -> service(repo).upload(alice, post.getId(),
                new MockMultipartFile("file", "x.png", "image/png", "<svg onload=alert(1)>".getBytes())));
        assertEquals(HttpStatus.UNSUPPORTED_MEDIA_TYPE, e.getStatusCode());
    }
}
