package ai.openapk.core.contact;

import ai.openapk.core.reports.EmailService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Set;

/**
 * {@code POST /api/public/contact} — the contact form on the openbin.ai
 * landing. Anonymous (under the /api/public/** permitAll) and CORS-limited
 * to the landing origins in {@code SecurityConfig}.
 *
 * <p>Unlike the abuse flow this answers honestly: 429 when throttled and
 * 503 when the mail did not go out, so the page can point a real visitor
 * at Discord or the email address instead of telling them it was sent.
 */
@RestController
public class ContactController {

    /** The form's topic list. Anything else is filed as "general" so the subject stays ours. */
    static final Set<String> TOPICS = Set.of("general", "sponsorship", "partnership", "press", "feedback");

    private final EmailService email;
    private final ContactThrottle throttle;

    public ContactController(EmailService email, ContactThrottle throttle) {
        this.email = email;
        this.throttle = throttle;
    }

    @PostMapping("/api/public/contact")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void contact(@Valid @RequestBody ContactRequest req, HttpServletRequest http) {
        // Bots get the same 204 as people, and no email.
        if (req.website() != null && !req.website().isBlank()) return;

        if (!throttle.tryAcquire(clientKey(http))) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "too many messages, try again later");
        }
        String topic = req.topic() != null && TOPICS.contains(req.topic()) ? req.topic() : "general";
        if (!email.sendContactMessage(topic, req.name(), req.email(), req.message())) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "message could not be sent");
        }
    }

    /**
     * Behind the load balancer the socket peer is the balancer; the LAST
     * X-Forwarded-For entry is the one it appended, everything before it is
     * whatever the client sent.
     */
    static String clientKey(HttpServletRequest req) {
        String xff = req.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            String last = xff.substring(xff.lastIndexOf(',') + 1).trim();
            if (!last.isEmpty()) return last.length() > 64 ? last.substring(0, 64) : last;
        }
        return String.valueOf(req.getRemoteAddr());
    }
}
