package ai.openapk.core.seo;

import ai.openapk.core.blog.BlogPostRepository;
import ai.openapk.core.blog.BlogShareService;
import ai.openapk.core.projects.ProjectKind;
import ai.openapk.core.reports.ProjectReportRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SitemapControllerTest {

    private final BlogPostRepository posts = mock(BlogPostRepository.class);
    private final ProjectReportRepository reports = mock(ProjectReportRepository.class);
    private final BlogShareService share = mock(BlogShareService.class);
    private final SitemapController controller = new SitemapController(posts, reports, share);

    @Test
    void eachAppListsOnlyTheContentItOwns() {
        Instant at = Instant.parse("2026-12-01T10:00:00Z");
        UUID bin = UUID.randomUUID();
        UUID apk = UUID.randomUUID();
        when(share.appBase()).thenReturn("https://app.openbin.ai");
        when(share.apkBase()).thenReturn("https://openapk.ai");
        when(share.postUrl("a-post")).thenReturn("https://app.openbin.ai/blog/a-post");
        when(posts.findSitemapRows(any())).thenReturn(List.<Object[]>of(new Object[]{"a-post", at}));
        when(reports.findSitemapRows(eq(Set.of(ProjectKind.BIN, ProjectKind.SCRIPT)), any()))
                .thenReturn(List.<Object[]>of(new Object[]{bin, at}));
        when(reports.findSitemapRows(eq(Set.of(ProjectKind.APK)), any()))
                .thenReturn(List.<Object[]>of(new Object[]{apk, at}));

        String openbin = controller.sitemap("openbin").getBody();
        assertTrue(openbin.contains("<loc>https://app.openbin.ai/blog/a-post</loc><lastmod>2026-12-01T10:00:00Z</lastmod>"));
        assertTrue(openbin.contains("<loc>https://app.openbin.ai/community/reports/" + bin + "</loc>"));
        assertFalse(openbin.contains(apk.toString()));

        String openapk = controller.sitemap("openapk").getBody();
        assertTrue(openapk.contains("<loc>https://openapk.ai/community/reports/" + apk + "</loc>"));
        assertFalse(openapk.contains("/blog/"));

        assertThrows(ResponseStatusException.class, () -> controller.sitemap("other"));
    }
}
