package ai.openapk.core.blog;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Escaping for the share page / RSS, and the cover-image boundary check. */
class BlogShareTest {

    @Test
    void escapesMarkupQuotesAndControlChars() {
        assertEquals("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;",
                BlogShareService.esc("<script>alert('x')</script>"));
        assertEquals("a&quot; onload=&quot;x", BlogShareService.esc("a\" onload=\"x"));
        assertEquals("AT&amp;T", BlogShareService.esc("AT&T"));
        assertEquals("ab", BlogShareService.esc("a\u0000\u0007b"));
        assertEquals("", BlogShareService.esc(null));
    }

    @Test
    void coverMustBeOneOfThePostsOwnImages() {
        UUID post = UUID.randomUUID();
        String own = BlogImageService.publicPath(post, UUID.randomUUID() + ".png");
        assertEquals(own, BlogService.validCover(post, own));
        assertNull(BlogService.validCover(post, ""));
        assertNull(BlogService.validCover(post, null));

        String other = BlogImageService.publicPath(UUID.randomUUID(), UUID.randomUUID() + ".png");
        assertThrows(ResponseStatusException.class, () -> BlogService.validCover(post, other));
        assertThrows(ResponseStatusException.class, () -> BlogService.validCover(post, "https://evil.example/x.png"));
        assertThrows(ResponseStatusException.class,
                () -> BlogService.validCover(post, BlogImageService.publicPath(post, "../../x.png")));
    }
}
