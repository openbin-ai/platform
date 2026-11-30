package ai.openapk.core.reports;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;

import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class AbuseReportHardeningTest {

    @Test
    void defangBreaksEveryLinkAMailClientWouldMakeClickable() {
        String lure = "OpenBin CLI re-auth: https://auth.openapk.ai/realms/openapk/device?user_code=OPIC-SJRF";

        String out = EmailService.defang(lure, 200);

        assertThat(out).doesNotContain("https://").doesNotContain("auth.openapk.ai");
        assertThat(out).contains("https[://]auth[.]openapk[.]ai/realms/openapk/device?user_code=OPIC-SJRF");
        // A bare domain is auto-linked too.
        assertThat(EmailService.defang("go to evil.example now", 200)).isEqualTo("go to evil[.]example now");
    }

    @Test
    void defangDropsControlCharactersAndTruncates() {
        assertThat(EmailService.defang("a\r\u0000b\u001b[31m", 200)).isEqualTo("ab[31m");
        assertThat(EmailService.defang("line one\nline two", 200)).isEqualTo("line one\nline two");
        assertThat(EmailService.defang("x".repeat(50), 10)).isEqualTo("x".repeat(10) + "…");
        assertThat(EmailService.defang(null, 10)).isEmpty();
    }

    @Test
    void templateProbesStayLiteralText() {
        String probe = "${7*7} {{7*7}} ${T(java.lang.Runtime).getRuntime()}";
        assertThat(EmailService.defang(probe, 200))
                .isEqualTo("${7*7} {{7*7}} ${T(java[.]lang[.]Runtime).getRuntime()}");
    }

    @Test
    void oneReportCanOnlyBeFlaggedAFewTimesADay() {
        AtomicLong now = new AtomicLong(1_000_000);
        var throttle = new AbuseReportThrottle(now::get);
        UUID report = UUID.randomUUID();

        for (int i = 0; i < AbuseReportThrottle.PER_REPORT; i++) {
            assertThat(throttle.tryAcquire(report, "client-" + i)).isTrue();
        }
        assertThat(throttle.tryAcquire(report, "someone-else")).isFalse();
        // A different report is unaffected.
        assertThat(throttle.tryAcquire(UUID.randomUUID(), "someone-else")).isTrue();

        now.addAndGet(AbuseReportThrottle.PER_REPORT_WINDOW.plus(Duration.ofSeconds(1)).toMillis());
        assertThat(throttle.tryAcquire(report, "someone-else")).isTrue();
    }

    @Test
    void oneAccountIsLimitedAcrossReports() {
        AtomicLong now = new AtomicLong(1_000_000);
        var throttle = new AbuseReportThrottle(now::get);

        for (int i = 0; i < AbuseReportThrottle.PER_CLIENT; i++) {
            assertThat(throttle.tryAcquire(UUID.randomUUID(), "203.0.113.9")).isTrue();
        }
        assertThat(throttle.tryAcquire(UUID.randomUUID(), "203.0.113.9")).isFalse();
        assertThat(throttle.tryAcquire(UUID.randomUUID(), "203.0.113.10")).isTrue();
    }

    @Test
    void globalCeilingHoldsWhenAddressesAndReportsRotate() {
        AtomicLong now = new AtomicLong(1_000_000);
        var throttle = new AbuseReportThrottle(now::get);

        for (int i = 0; i < AbuseReportThrottle.GLOBAL; i++) {
            assertThat(throttle.tryAcquire(UUID.randomUUID(), "client-" + i)).isTrue();
        }
        assertThat(throttle.tryAcquire(UUID.randomUUID(), "fresh-client")).isFalse();

        now.addAndGet(AbuseReportThrottle.GLOBAL_WINDOW.plus(Duration.ofSeconds(1)).toMillis());
        assertThat(throttle.tryAcquire(UUID.randomUUID(), "fresh-client")).isTrue();
    }

    private static Jwt token(Boolean emailVerified) {
        var b = Jwt.withTokenValue("t").header("alg", "none").subject("user-1");
        if (emailVerified != null) b.claim("email_verified", emailVerified);
        return b.build();
    }

    @Test
    void onlyAnExplicitlyUnverifiedEmailIsRefusedAndNeverOnSelfHosted() {
        assertThat(CommunityController.emailVerifiedEnough(token(true), false)).isTrue();
        assertThat(CommunityController.emailVerifiedEnough(token(false), false)).isFalse();
        assertThat(CommunityController.emailVerifiedEnough(token(null), false)).isTrue();
        assertThat(CommunityController.emailVerifiedEnough(token(false), true)).isTrue();
    }
}
