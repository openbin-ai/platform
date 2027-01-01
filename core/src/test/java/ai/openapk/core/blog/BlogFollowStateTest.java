package ai.openapk.core.blog;

import ai.openapk.core.auth.User;
import ai.openapk.core.notifications.NotificationService;
import ai.openapk.core.social.FollowRepository;
import ai.openapk.core.social.ReportCommentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The post page's follow button starts from what the viewer already follows. */
class BlogFollowStateTest {

    private final BlogPostRepository posts = mock(BlogPostRepository.class);
    private final FollowRepository follows = mock(FollowRepository.class);
    private final BlogService service = new BlogService(posts, mock(PostVoteRepository.class),
            mock(ReportCommentRepository.class), mock(BlogImageService.class),
            mock(NamedParameterJdbcTemplate.class), mock(NotificationService.class), follows);

    @Test
    void postReportsWhetherTheViewerFollowsTheAuthor() {
        User author = user();
        User follower = user();
        User stranger = user();
        BlogPost p = new BlogPost();
        p.setId(UUID.randomUUID());
        p.setAuthor(author);
        p.setTitle("Title");
        p.setSlug("title");
        p.setBodyMd("body");
        p.setPublishedAt(Instant.now());
        when(posts.findBySlug("title")).thenReturn(Optional.of(p));
        when(follows.existsByFollowerIdAndFolloweeId(follower.getId(), author.getId())).thenReturn(true);

        assertTrue(service.bySlug("title", follower).amFollowingAuthor());
        assertFalse(service.bySlug("title", stranger).amFollowingAuthor());
        assertFalse(service.bySlug("title", author).amFollowingAuthor());
        assertFalse(service.bySlug("title", null).amFollowingAuthor());
    }

    private static User user() {
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setEmail("a@example.test");
        return u;
    }
}
