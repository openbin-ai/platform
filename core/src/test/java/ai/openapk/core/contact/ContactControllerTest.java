package ai.openapk.core.contact;

import ai.openapk.core.reports.EmailService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.server.ResponseStatusException;

import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ContactControllerTest {

    private static ContactRequest msg(String topic, String website) {
        return new ContactRequest("Ada", "ada@example.org", topic, "Hello, I have a question.", website);
    }

    private static MockHttpServletRequest from(String xff) {
        var req = new MockHttpServletRequest("POST", "/api/public/contact");
        if (xff != null) req.addHeader("X-Forwarded-For", xff);
        return req;
    }

    @Test
    void aFilledHoneypotIsAcceptedButNeverMailed() {
        EmailService email = mock(EmailService.class);
        var controller = new ContactController(email, new ContactThrottle());

        controller.contact(msg("general", "https://spam.example"), from("1.2.3.4"));

        verify(email, never()).sendContactMessage(any(), any(), any(), any());
    }

    @Test
    void anUnknownTopicIsFiledAsGeneralSoTheSubjectStaysOurs() {
        EmailService email = mock(EmailService.class);
        when(email.sendContactMessage(any(), any(), any(), any())).thenReturn(true);
        var controller = new ContactController(email, new ContactThrottle());

        controller.contact(msg("URGENT: verify your account", null), from("1.2.3.4"));
        controller.contact(msg("sponsorship", null), from("1.2.3.4"));

        verify(email).sendContactMessage("general", "Ada", "ada@example.org", "Hello, I have a question.");
        verify(email).sendContactMessage("sponsorship", "Ada", "ada@example.org", "Hello, I have a question.");
    }

    @Test
    void oneAddressIsCutOffAfterAFewMessagesAndSaysSo() {
        EmailService email = mock(EmailService.class);
        when(email.sendContactMessage(any(), any(), any(), any())).thenReturn(true);
        var controller = new ContactController(email, new ContactThrottle());

        for (int i = 0; i < ContactThrottle.PER_CLIENT; i++) {
            controller.contact(msg("general", null), from("9.9.9.9"));
        }
        assertThatThrownBy(() -> controller.contact(msg("general", null), from("9.9.9.9")))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
        // A different address still has room.
        controller.contact(msg("general", null), from("8.8.8.8"));
    }

    @Test
    void aFailedSendIsReportedSoThePageCanOfferAnotherRoute() {
        EmailService email = mock(EmailService.class);
        when(email.sendContactMessage(any(), any(), any(), any())).thenReturn(false);
        var controller = new ContactController(email, new ContactThrottle());

        assertThatThrownBy(() -> controller.contact(msg("general", null), from("1.2.3.4")))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
    }

    @Test
    void theClientKeyIsTheBalancersEntryNotWhatTheCallerClaimed() {
        assertThat(ContactController.clientKey(from("6.6.6.6, 10.0.0.1, 203.0.113.7"))).isEqualTo("203.0.113.7");
        assertThat(ContactController.clientKey(from(null))).isEqualTo("127.0.0.1");
    }

    @Test
    void theGlobalCeilingHoldsWhenAddressesRotateAndClearsWithTime() {
        AtomicLong now = new AtomicLong(1_000_000);
        var throttle = new ContactThrottle(now::get);

        for (int i = 0; i < ContactThrottle.GLOBAL; i++) {
            assertThat(throttle.tryAcquire("client-" + i)).isTrue();
        }
        assertThat(throttle.tryAcquire("fresh-address")).isFalse();

        now.addAndGet(ContactThrottle.GLOBAL_WINDOW.toMillis() + 1);
        assertThat(throttle.tryAcquire("fresh-address")).isTrue();
    }
}
