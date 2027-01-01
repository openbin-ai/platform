package ai.openapk.core.plugins;

import ai.openapk.core.plugins.dto.PluginDtos.Detail;
import ai.openapk.core.plugins.dto.PluginDtos.Page;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Anonymous marketplace reads (under /api/public/**, which SecurityConfig
 * permits): the store in the app, the BINNY page on openbin.ai and `binny plugin` use them.
 */
@RestController
@RequestMapping("/api/public/plugins")
public class PluginPublicController {

    private final PluginService service;

    public PluginPublicController(PluginService service) {
        this.service = service;
    }

    @GetMapping
    public Page list(@RequestParam(required = false) String q, @RequestParam(defaultValue = "downloads") String sort,
                     @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "24") int size) {
        return service.list(q, sort, page, size);
    }

    @GetMapping("/{id}")
    public Detail get(@PathVariable String id) {
        return service.get(id);
    }

    @GetMapping("/{id}/versions/{version}/download")
    public ResponseEntity<byte[]> download(@PathVariable String id, @PathVariable String version, HttpServletRequest req) {
        var d = service.download(id, version, "GET".equals(req.getMethod()));
        if (d.redirect() != null) {
            return ResponseEntity.status(HttpStatus.FOUND).location(d.redirect())
                    .header(HttpHeaders.CACHE_CONTROL, "no-store").build();
        }
        return attachment(d);
    }

    /** The author's picture, served so that a browser can only ever treat it as one. */
    @GetMapping("/{id}/icon")
    public ResponseEntity<byte[]> icon(@PathVariable String id) {
        var icon = service.icon(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(icon.type()))
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
                .body(icon.bytes());
    }

    /** A whole archive as a download. */
    public static ResponseEntity<byte[]> attachment(PluginService.Download d) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + d.filename() + "\"")
                .body(d.bytes());
    }
}
