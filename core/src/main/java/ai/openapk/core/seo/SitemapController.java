package ai.openapk.core.seo;

import ai.openapk.core.blog.BlogPostRepository;
import ai.openapk.core.blog.BlogShareService;
import ai.openapk.core.projects.ProjectKind;
import ai.openapk.core.reports.ProjectReportRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Sitemaps for the pages the static sites can't list at build time: blog posts
 * and published reports. Each app's robots.txt points here, which is what lets
 * a sitemap on the API host speak for another domain. Every URL appears under
 * the app that owns it, matching the pages' canonical tags.
 */
@RestController
@RequestMapping("/api/community/sitemap")
public class SitemapController {

    /** The protocol allows 50,000 URLs per file; two sources share it. */
    private static final PageRequest LIMIT = PageRequest.of(0, 25_000);

    private final BlogPostRepository posts;
    private final ProjectReportRepository reports;
    private final BlogShareService share;

    public SitemapController(BlogPostRepository posts, ProjectReportRepository reports, BlogShareService share) {
        this.posts = posts;
        this.reports = reports;
        this.share = share;
    }

    @GetMapping("/{app}.xml")
    public ResponseEntity<String> sitemap(@PathVariable String app) {
        Map<String, Instant> urls = new LinkedHashMap<>();
        switch (app) {
            case "openbin" -> {
                posts.findSitemapRows(LIMIT).forEach(r -> urls.put(share.postUrl((String) r[0]), (Instant) r[1]));
                addReports(urls, share.appBase(), Set.of(ProjectKind.BIN, ProjectKind.SCRIPT));
            }
            case "openapk" -> addReports(urls, share.apkBase(), Set.of(ProjectKind.APK));
            default -> throw new ResponseStatusException(HttpStatus.NOT_FOUND, "no such sitemap");
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/xml;charset=UTF-8"))
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=3600")
                .body(render(urls));
    }

    private void addReports(Map<String, Instant> urls, String base, Set<ProjectKind> kinds) {
        List<Object[]> rows = reports.findSitemapRows(kinds, LIMIT);
        rows.forEach(r -> urls.put(base + "/community/reports/" + r[0], (Instant) r[1]));
    }

    /** URLs are built from configured hosts, slugs and UUIDs, none of which need XML escaping. */
    private static String render(Map<String, Instant> urls) {
        StringBuilder x = new StringBuilder(256 + urls.size() * 140);
        x.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        x.append("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
        urls.forEach((url, changed) -> {
            x.append("  <url><loc>").append(url).append("</loc>");
            if (changed != null) x.append("<lastmod>").append(changed).append("</lastmod>");
            x.append("</url>\n");
        });
        return x.append("</urlset>\n").toString();
    }
}
