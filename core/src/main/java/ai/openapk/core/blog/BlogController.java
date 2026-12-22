package ai.openapk.core.blog;

import ai.openapk.core.auth.CurrentUserService;
import ai.openapk.core.blog.dto.BlogPostDetail;
import ai.openapk.core.blog.dto.BlogPostRequest;
import ai.openapk.core.blog.dto.BlogPostSummary;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Authoring surface for blog posts — everything here requires auth
 * (/api/** is authenticated by default in SecurityConfig). Anonymous reads
 * live on {@link BlogPublicController} under /api/community/blog/**.
 */
@RestController
@RequestMapping("/api/blog")
public class BlogController {

    private final BlogService service;
    private final BlogImageService images;
    private final CurrentUserService currentUser;

    public BlogController(BlogService service, BlogImageService images, CurrentUserService currentUser) {
        this.service = service;
        this.images = images;
        this.currentUser = currentUser;
    }

    /** The caller's own posts, drafts included. */
    @GetMapping
    public List<BlogPostSummary> mine() {
        return service.mine(currentUser.current());
    }

    /** One of the caller's own posts by id — what the editor loads. */
    @GetMapping("/{id}")
    public BlogPostDetail one(@PathVariable UUID id) {
        return service.ownById(currentUser.current(), id);
    }

    /**
     * Upload an image into one of the caller's posts. Returns the path to put
     * in the markdown; the frontend prefixes the API origin when rendering.
     */
    @PostMapping("/{id}/images")
    @ResponseStatus(HttpStatus.CREATED)
    public BlogImageService.Uploaded uploadImage(@PathVariable UUID id,
                                                 @RequestParam("file") MultipartFile file) {
        return images.upload(currentUser.current(), id, file);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public BlogPostDetail create(@Valid @RequestBody BlogPostRequest req) {
        return service.create(currentUser.current(), req);
    }

    @PutMapping("/{id}")
    public BlogPostDetail update(@PathVariable UUID id, @Valid @RequestBody BlogPostRequest req) {
        return service.update(currentUser.current(), id, req);
    }

    /** {@code POST /api/blog/{id}/publish?publish=false} to unpublish. */
    @PostMapping("/{id}/publish")
    public BlogPostDetail publish(@PathVariable UUID id,
                                  @RequestParam(defaultValue = "true") boolean publish) {
        return service.publish(currentUser.current(), id, publish);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        service.delete(currentUser.current(), id);
    }

    /** Toggle the caller's upvote; returns the new count. */
    @PostMapping("/{id}/upvote")
    public Map<String, Object> upvote(@PathVariable UUID id) {
        long count = service.toggleUpvote(currentUser.current(), id);
        return Map.of("upvotes", count);
    }
}
