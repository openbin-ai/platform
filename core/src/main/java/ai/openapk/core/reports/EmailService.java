package ai.openapk.core.reports;

import ai.openapk.core.config.OpenApkProperties;
import ai.openapk.core.projects.ProjectKind;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.sesv2.SesV2Client;
import software.amazon.awssdk.services.sesv2.model.Body;
import software.amazon.awssdk.services.sesv2.model.Content;
import software.amazon.awssdk.services.sesv2.model.Destination;
import software.amazon.awssdk.services.sesv2.model.EmailContent;
import software.amazon.awssdk.services.sesv2.model.Message;
import software.amazon.awssdk.services.sesv2.model.SendEmailRequest;

import java.util.UUID;

/**
 * Outbound email — currently used only by the anonymous abuse-report flow
 * but designed to grow into queue-position notifications and other
 * transactional emails the product will need.
 *
 * <p>The SES client is lazy: if {@code openapk.email.region} or
 * {@code openapk.email.abuse-to} is blank (typical dev), every send is a
 * no-op that logs at INFO and returns. This keeps local development free
 * of AWS-credential setup while making prod-style sending automatic when
 * the env vars land.
 */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final OpenApkProperties.Email cfg;
    private final OpenApkProperties.Web web;
    private volatile SesV2Client client;

    public EmailService(OpenApkProperties props) {
        this.cfg = props.email();
        this.web = props.web();
    }

    /**
     * Send the abuse-report email to the operator. Plain text only.
     *
     * <p>Everything users wrote (the report title is the flagged author's,
     * the reason is the flagger's, and the two can be the same person) is
     * hostile input aimed at whoever reads this inbox:
     * it has carried sign-in links dressed up as product notices. So none of
     * it goes in the subject, and in the body every link is defanged so the
     * mail client cannot make it clickable. The only live link is ours, built
     * from the report id.
     *
     * @param reporterId    the flagging account, for a ban if it is abusive
     * @param reporterEmail that account's email
     */
    public void sendAbuseReport(UUID reportId, String reportTitle, String reason,
                                UUID reporterId, String reporterEmail) {
        if (!isConfigured()) {
            log.info("[email] abuse-report SKIPPED (no SES config) report={} reporter={} reason={}",
                    reportId, reporterId,
                    truncate(reason, 200));
            return;
        }
        String subject = "[abuse] community report flagged (" + reportId.toString().substring(0, 8) + ")";
        String reporter = (reporterEmail == null || reporterEmail.isBlank() ? "(no email)" : reporterEmail)
                + " (account " + reporterId + ")";
        String body = """
                A community report has been flagged.

                Report ID: %s
                View it: %s
                Reporter: %s

                Everything below was typed by users and is untrusted. Links in
                it are deliberately broken ("[.]", "[://]"). Do not repair and
                open them, and do not approve any sign-in or device code they
                ask for: OpenBin never sends those through abuse reports.

                Title: %s

                Reason:
                %s
                """.formatted(
                reportId,
                web.openbinUrl().replaceAll("/+$", "") + "/community/reports/" + reportId,
                reporter,
                defang(reportTitle, 200).replace('\n', ' '),
                defang(reason, 2000)
        );
        try {
            sesClient().sendEmail(SendEmailRequest.builder()
                    .fromEmailAddress(cfg.abuseFrom())
                    .destination(Destination.builder().toAddresses(cfg.abuseTo()).build())
                    .content(EmailContent.builder()
                            .simple(Message.builder()
                                    .subject(Content.builder().data(subject).build())
                                    .body(Body.builder()
                                            .text(Content.builder().data(body).build())
                                            .build())
                                    .build())
                            .build())
                    .build());
            log.info("[email] abuse-report SENT report={}", reportId);
        } catch (RuntimeException e) {
            // SES failures are not user-facing — the abuse-report endpoint
            // still returns 204 so a malicious reporter can't probe outage
            // state. Log loudly for ops.
            log.error("[email] abuse-report FAILED report={}: {}", reportId, e.toString());
        }
    }

    /**
     * Forward a message from the landing's contact form to the operator.
     * The form needs no account, so this is the same inbox the abuse flow
     * had to be locked down to protect, and the same rules apply: nothing
     * the sender typed goes in the subject, and every field, the reply
     * address included, is defanged so the mail client links nothing.
     *
     * @return false only when SES rejected the send, so the caller can tell
     *         the visitor to use another route; an unconfigured dev setup
     *         logs and returns true.
     */
    public boolean sendContactMessage(String topic, String name, String replyTo, String message) {
        if (!isConfigured()) {
            log.info("[email] contact SKIPPED (no SES config) topic={} chars={}", topic, message == null ? 0 : message.length());
            return true;
        }
        String subject = "[contact] " + topic + " message from the openbin.ai form";
        String body = """
                Someone used the contact form on openbin.ai.

                Everything below was typed by an anonymous visitor and is
                untrusted. Links and addresses in it are deliberately broken
                ("[.]", "[://]"). Do not approve any sign-in or device code
                it asks for: OpenBin never sends those through this form.

                Topic: %s
                Name: %s
                Reply to (retype it, "[.]" is "."): %s

                Message:
                %s
                """.formatted(
                topic,
                defang(name, 120).replace('\n', ' '),
                defang(replyTo, 200).replace('\n', ' '),
                defang(message, 5000)
        );
        try {
            sesClient().sendEmail(SendEmailRequest.builder()
                    .fromEmailAddress(cfg.abuseFrom())
                    .destination(Destination.builder().toAddresses(cfg.abuseTo()).build())
                    .content(EmailContent.builder()
                            .simple(Message.builder()
                                    .subject(Content.builder().data(subject).build())
                                    .body(Body.builder()
                                            .text(Content.builder().data(body).build())
                                            .build())
                                    .build())
                            .build())
                    .build());
            log.info("[email] contact SENT topic={}", topic);
            return true;
        } catch (RuntimeException e) {
            log.error("[email] contact FAILED topic={}: {}", topic, e.toString());
            return false;
        }
    }

    private static final java.util.regex.Pattern DOT_BETWEEN_WORDS =
            java.util.regex.Pattern.compile("(?<=[\\p{L}\\p{N}])\\.(?=[\\p{L}\\p{N}])");

    /**
     * Make user text safe to read in a mail client: drop control characters
     * (newlines stay, callers flatten them where a single line is needed) and
     * break anything a client would auto-link, so "https://a.example/x" reads
     * "https[://]a[.]example/x" and "a.example" reads "a[.]example".
     */
    static String defang(String s, int max) {
        if (s == null) return "";
        String t = s.replaceAll("[\\p{Cntrl}&&[^\n]]", "").trim();
        if (t.length() > max) t = t.substring(0, max) + "…";
        t = t.replace("://", "[://]");
        return DOT_BETWEEN_WORDS.matcher(t).replaceAll("[.]");
    }

    /**
     * Transactional confirmation that a decompile finished and the project
     * is ready to view. Sent for both APK (JADX) and BIN (CLI ingest) flows;
     * frontend URL differs per kind so the user clicks straight into the
     * right SPA.
     */
    public void sendDecompileComplete(String toAddress, String projectName, ProjectKind kind, UUID projectId) {
        if (!isConfigured()) {
            log.info("[email] decompile-complete SKIPPED (no SES config) to={} project={}", toAddress, projectId);
            return;
        }
        String url = projectUrlFor(kind, projectId);
        String subject = "Decompile finished: " + safe(projectName, 120);
        String body = """
                Your project is ready to view.

                Project: %s
                Open it here: %s

                You can turn these emails off anytime in Settings → Email preferences.
                """.formatted(safe(projectName, 200), url);
        sendTransactional(toAddress, subject, body, "decompile-complete project=" + projectId);
    }

    /**
     * Transactional confirmation that a community report was published. The
     * URL is the public community-feed path so the author can share it.
     */
    public void sendReportPublished(String toAddress, String reportTitle, UUID reportId) {
        if (!isConfigured()) {
            log.info("[email] report-published SKIPPED (no SES config) to={} report={}", toAddress, reportId);
            return;
        }
        String url = "https://openbin.ai/community/reports/" + reportId;
        String subject = "Report published: " + safe(reportTitle, 120);
        String body = """
                Your report is live in the community feed.

                Title: %s
                Public link: %s

                You can unpublish it any time from the report page. Turn these
                emails off in Settings → Email preferences.
                """.formatted(safe(reportTitle, 200), url);
        sendTransactional(toAddress, subject, body, "report-published report=" + reportId);
    }

    /**
     * "We received your abuse report" confirmation. Sent ONLY to the account
     * email of a signed-in flagger, and carries no user-written text.
     *
     * <p>It used to go to whatever address was typed into the anonymous form
     * and quote the report title. Together that made this endpoint a relay:
     * publish a report whose title is a lure, flag it with a victim's
     * address, and the victim receives the lure from our own sender.
     */
    public void sendAbuseReportConfirmation(String toAddress, UUID reportId) {
        if (!isConfigured()) {
            log.info("[email] abuse-confirmation SKIPPED (no SES config) to={} report={}", toAddress, reportId);
            return;
        }
        String subject = "Abuse report received";
        String body = """
                Thanks, we received your abuse report.

                A human will review it. We don't reply to every report
                individually; if action is taken, you may see the content
                disappear from the community feed.
                """;
        sendTransactional(toAddress, subject, body, "abuse-confirmation report=" + reportId);
    }

    /**
     * "X started following you." Links to the follower's public profile
     * so the recipient can decide whether to follow back. Profile URLs
     * live on openapk.ai (the APK product is the primary surface for
     * researcher profiles); a future per-product fork can pass {@code kind}
     * if the profile pages diverge.
     */
    public void sendNewFollower(String toAddress, String followerName, UUID followerId) {
        if (!isConfigured()) {
            log.info("[email] new-follower SKIPPED (no SES config) to={} follower={}", toAddress, followerId);
            return;
        }
        String url = "https://openapk.ai/u/" + followerId;
        String subject = followerName + " started following you";
        String body = """
                %s is now following your community research on OpenBin.

                See their profile: %s

                Turn off follower notifications in Settings → Email preferences.
                """.formatted(safe(followerName, 100), url);
        sendTransactional(toAddress, subject, body, "new-follower follower=" + followerId);
    }

    /**
     * "X commented on your report." Deep-links to the public report page
     * so the recipient sees the comment in context. The comment body itself
     * isn't included — replies can be long and we'd rather the user click
     * through to the threaded view than read a wall of text in their inbox.
     */
    public void sendCommentOnMyReport(String toAddress, String commenterName, String reportTitle, UUID reportId) {
        if (!isConfigured()) {
            log.info("[email] comment-on-report SKIPPED (no SES config) to={} report={}", toAddress, reportId);
            return;
        }
        String url = "https://openbin.ai/community/reports/" + reportId;
        String subject = commenterName + " commented on " + safe(reportTitle, 80);
        String body = """
                %s left a comment on your community report.

                Report: %s
                Read it here: %s

                Turn off comment notifications in Settings → Email preferences.
                """.formatted(safe(commenterName, 100), safe(reportTitle, 200), url);
        sendTransactional(toAddress, subject, body, "comment-on-report report=" + reportId);
    }

    /**
     * "X replied to your comment on report Y." Same deep link as the
     * comment-on-report notify because Patternfly-style comment threads
     * are rendered inline on the report page; we don't anchor to the
     * specific comment id (would require a fragment in the URL and the
     * frontend doesn't auto-scroll yet).
     */
    public void sendReplyToMyComment(String toAddress, String replierName, String reportTitle, UUID reportId) {
        if (!isConfigured()) {
            log.info("[email] reply-to-comment SKIPPED (no SES config) to={} report={}", toAddress, reportId);
            return;
        }
        String url = "https://openbin.ai/community/reports/" + reportId;
        String subject = replierName + " replied to your comment";
        String body = """
                %s replied to your comment on a community report.

                Report: %s
                See the reply: %s

                Turn off reply notifications in Settings → Email preferences.
                """.formatted(safe(replierName, 100), safe(reportTitle, 200), url);
        sendTransactional(toAddress, subject, body, "reply-to-comment report=" + reportId);
    }

    /**
     * "X invited you to collaborate on project Y as VIEWER/EDITOR." Routes
     * to the right product surface by project kind — APK projects open on
     * openapk.ai, BIN on app.openbin.ai. Both products share the auth
     * realm so a single sign-in lets the invitee land on either.
     */
    public void sendCollaboratorInvite(String toAddress, String inviterName, String projectName,
                                       ProjectKind kind, UUID projectId, String role) {
        if (!isConfigured()) {
            log.info("[email] collaborator-invite SKIPPED (no SES config) to={} project={}", toAddress, projectId);
            return;
        }
        String url = projectUrlFor(kind, projectId);
        String roleLabel = "EDITOR".equals(role) ? "an editor" : "a viewer";
        String subject = inviterName + " invited you to " + safe(projectName, 80);
        String body = """
                %s added you to a project as %s on OpenBin.

                Project: %s
                Open it: %s

                Turn off invite notifications in Settings → Email preferences.
                """.formatted(safe(inviterName, 100), roleLabel, safe(projectName, 200), url);
        sendTransactional(toAddress, subject, body, "collaborator-invite project=" + projectId);
    }

    /**
     * Shared sendEmail wrapper used by every transactional path. From/region
     * come from {@code openapk.email.abuseFrom} for now — there's no
     * separate "noreply" identity in SES yet; revisit when we verify a
     * second sender domain.
     */
    /**
     * "Someone commented on your post." Goes only to the post author's own
     * account address. Per the outbound-mail policy the subject carries no
     * user-written text, and the commenter name and post title are defanged
     * in the body (either could be attacker-chosen).
     */
    public void sendCommentOnMyPost(String toAddress, String commenterName, String postTitle, String postSlug) {
        if (!isConfigured()) {
            log.info("[email] comment-on-post SKIPPED (no SES config) to={} post={}", toAddress, postSlug);
            return;
        }
        String body = """
                %s left a comment on your blog post.

                Post: %s
                Read it here: %s

                Turn off comment notifications in Settings → Email preferences.
                """.formatted(defang(commenterName, 100).replace('\n', ' '),
                defang(postTitle, 200).replace('\n', ' '), postUrlFor(postSlug));
        sendTransactional(toAddress, "New comment on your post", body, "comment-on-post post=" + postSlug);
    }

    /** "Someone replied to your comment on a post." Same rules as above. */
    public void sendReplyToMyPostComment(String toAddress, String replierName, String postTitle, String postSlug) {
        if (!isConfigured()) {
            log.info("[email] reply-to-post-comment SKIPPED (no SES config) to={} post={}", toAddress, postSlug);
            return;
        }
        String body = """
                %s replied to your comment on a blog post.

                Post: %s
                See the reply: %s

                Turn off reply notifications in Settings → Email preferences.
                """.formatted(defang(replierName, 100).replace('\n', ' '),
                defang(postTitle, 200).replace('\n', ' '), postUrlFor(postSlug));
        sendTransactional(toAddress, "New reply to your comment", body, "reply-to-post-comment post=" + postSlug);
    }

    private String postUrlFor(String slug) {
        String base = web == null || web.openbinUrl() == null ? "https://app.openbin.ai" : web.openbinUrl();
        // Slugs are [a-z0-9-] by construction; encode anyway, it costs nothing.
        return base.replaceAll("/+$", "") + "/blog/"
                + java.net.URLEncoder.encode(slug, java.nio.charset.StandardCharsets.UTF_8);
    }

    private void sendTransactional(String toAddress, String subject, String body, String label) {
        try {
            sesClient().sendEmail(SendEmailRequest.builder()
                    .fromEmailAddress(cfg.abuseFrom())
                    .destination(Destination.builder().toAddresses(toAddress).build())
                    .content(EmailContent.builder()
                            .simple(Message.builder()
                                    .subject(Content.builder().data(subject).build())
                                    .body(Body.builder()
                                            .text(Content.builder().data(body).build())
                                            .build())
                                    .build())
                            .build())
                    .build());
            log.info("[email] {} SENT to={}", label, toAddress);
        } catch (RuntimeException e) {
            log.error("[email] {} FAILED to={}: {}", label, toAddress, e.toString());
        }
    }

    private String projectUrlFor(ProjectKind kind, UUID id) {
        // APK projects open in the OpenAPK web app, everything else in the
        // OpenBin one. Hosts come from openapk.web.* so a self-hosted
        // install links to itself.
        String base = kind == ProjectKind.APK ? web.openapkUrl() : web.openbinUrl();
        return base.replaceAll("/+$", "") + "/projects/" + id;
    }

    private boolean isConfigured() {
        return cfg != null
                && cfg.region() != null && !cfg.region().isBlank()
                && cfg.abuseFrom() != null && !cfg.abuseFrom().isBlank()
                && cfg.abuseTo() != null && !cfg.abuseTo().isBlank();
    }

    private SesV2Client sesClient() {
        // Double-checked locking — only build the client the first time
        // we actually need it. Avoids paying SDK startup cost during boot
        // when SES is never used in dev.
        SesV2Client c = client;
        if (c == null) {
            synchronized (this) {
                c = client;
                if (c == null) {
                    c = SesV2Client.builder().region(Region.of(cfg.region())).build();
                    client = c;
                }
            }
        }
        return c;
    }

    private static String safe(String s, int max) {
        if (s == null) return "";
        String t = s.replace("\r", "").trim();
        return t.length() <= max ? t : t.substring(0, max) + "…";
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }
}
