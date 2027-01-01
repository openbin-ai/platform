package ai.openapk.core.blog;

import ai.openapk.core.auth.User;
import ai.openapk.core.blog.dto.BlogPostRequest;
import ai.openapk.core.notifications.NotificationService;
import ai.openapk.core.social.FollowRepository;
import ai.openapk.core.social.ReportCommentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** A bot account drafts; only the review path puts its writing in public. */
class BotPostReviewTest {

    private final BlogPostRepository posts = mock(BlogPostRepository.class);
    private final NotificationService notifications = mock(NotificationService.class);
    private final BlogService service = new BlogService(posts, mock(PostVoteRepository.class),
            mock(ReportCommentRepository.class), mock(BlogImageService.class),
            mock(NamedParameterJdbcTemplate.class), notifications,
            mock(FollowRepository.class));

    private final User bot = user(true);
    private final User human = user(false);

    @BeforeEach
    void saveReturnsItsArgument() {
        when(posts.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void botCannotPublish() {
        BlogPost p = post(bot, false);
        assertForbidden(() -> service.publish(bot, p.getId(), true));
        assertFalse(p.isPublished());
        verifyNoInteractions(notifications);
    }

    @Test
    void botEditsDraftsButNotLivePosts() {
        BlogPost draft = post(bot, false);
        service.update(bot, draft.getId(), req("new"));
        assertEquals("new", draft.getBodyMd());

        BlogPost live = post(bot, true);
        assertForbidden(() -> service.update(bot, live.getId(), req("swapped")));
        assertEquals("body", live.getBodyMd());
    }

    @Test
    void approvalPublishesTheReviewedTextAndNotifiesOnce() {
        BlogPost p = post(bot, false);
        p.setBodyMd("changed by the bot after review started");
        var out = service.approveBotPost(p.getId(), req("reviewed"));
        assertTrue(p.isPublished());
        assertEquals("reviewed", p.getBodyMd());
        assertTrue(out.authorIsBot());

        service.unpublishBotPost(p.getId());
        service.approveBotPost(p.getId(), req("reviewed"));
        verify(notifications, times(1)).notifyFollowersOfNewPost(bot, p);
    }

    @Test
    void reviewPathCannotTouchAHumansPost() {
        UUID id = post(human, false).getId();
        for (Runnable r : List.<Runnable>of(
                () -> service.botPost(id),
                () -> service.updateBotPost(id, req("x")),
                () -> service.approveBotPost(id, req("x")),
                () -> service.unpublishBotPost(id),
                () -> service.deleteBotPost(id))) {
            assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class, r::run).getStatusCode());
        }
    }

    @Test
    void humansStillPublishThemselves() {
        BlogPost p = post(human, false);
        service.publish(human, p.getId(), true);
        assertTrue(p.isPublished());
        service.update(human, p.getId(), req("edit"));
        assertEquals("edit", p.getBodyMd());
    }

    private static void assertForbidden(Runnable r) {
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(ResponseStatusException.class, r::run).getStatusCode());
    }

    private static BlogPostRequest req(String body) {
        return new BlogPostRequest("Title", null, body, null, List.of());
    }

    private BlogPost post(User author, boolean live) {
        BlogPost p = new BlogPost();
        p.setId(UUID.randomUUID());
        p.setAuthor(author);
        p.setTitle("Title");
        p.setSlug("title");
        p.setBodyMd("body");
        if (live) p.setPublishedAt(Instant.now());
        when(posts.findById(p.getId())).thenReturn(Optional.of(p));
        return p;
    }

    private static User user(boolean isBot) {
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setEmail("a@example.test");
        u.setBot(isBot);
        return u;
    }
}
