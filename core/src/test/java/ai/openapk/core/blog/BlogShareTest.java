package ai.openapk.core.blog;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import ai.openapk.core.config.OpenApkProperties;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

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

    private static BlogShareService service() {
        OpenApkProperties props = mock(OpenApkProperties.class);
        when(props.web()).thenReturn(new OpenApkProperties.Web(
                "https://app.openbin.ai", "https://openapk.ai", null, null, false, "https://api.openapk.ai"));
        return new BlogShareService(null, props);
    }

    private static BlogShareService.Card card(String cover) {
        return new BlogShareService.Card("Web server in <asm>", "A write-up", "web-server", "2026-08-22T14:18:23Z",
                "HELIOS", "helios_x", cover);
    }

    @Test
    void postWithoutCoverStillGetsALargeCardWithTheBrandImage() {
        String h = service().render(card(null), false);
        assertTrue(h.contains("<meta property=\"og:image\" content=\"" + BlogShareService.FALLBACK_IMAGE + "\">"), h);
        assertTrue(h.contains("<meta name=\"twitter:image\" content=\"" + BlogShareService.FALLBACK_IMAGE + "\">"));
        assertTrue(h.contains("<meta name=\"twitter:card\" content=\"summary_large_image\">"));
        assertTrue(h.contains("og:image:width"));
        assertTrue(h.contains("<meta property=\"og:url\" content=\"https://app.openbin.ai/blog/web-server\">"));
        assertTrue(h.contains("<meta property=\"og:site_name\" content=\"OpenBin\">"));
        assertTrue(h.contains("Web server in &lt;asm&gt;"));
        assertFalse(h.contains("<asm>"));
        assertTrue(h.contains("<meta name=\"twitter:creator\" content=\"@helios_x\">"));
    }

    @Test
    void coverIsServedFromTheApiAndOpenApkLinksPointBackAtOpenApk() {
        String cover = "/api/community/blog/images/" + UUID.randomUUID() + "/" + UUID.randomUUID() + ".png";
        String h = service().render(card(cover), true);
        assertTrue(h.contains("<meta property=\"og:image\" content=\"https://api.openapk.ai" + cover + "\">"));
        assertFalse(h.contains("og:image:width"), "real covers have unknown dimensions");
        assertTrue(h.contains("<meta property=\"og:url\" content=\"https://openapk.ai/blog/web-server\">"));
        assertTrue(h.contains("<meta property=\"og:site_name\" content=\"OpenAPK\">"));
        assertTrue(h.contains("<link rel=\"canonical\" href=\"https://app.openbin.ai/blog/web-server\">"));
        assertTrue(h.contains("content=\"0;url=https://openapk.ai/blog/web-server\""));
    }
}
