package ai.openapk.core.reports;

import ai.openapk.core.auth.CurrentUserService;
import ai.openapk.core.media.MediaService;
import ai.openapk.core.projects.ProjectKind;
import ai.openapk.core.reports.dto.AbuseReportRequest;
import ai.openapk.core.reports.dto.CommunityReportDetail;
import ai.openapk.core.reports.dto.CommunityReportSummary;
import ai.openapk.core.social.CommentsService;
import ai.openapk.core.social.SocialService;
import ai.openapk.core.social.dto.CommentResponse;
import ai.openapk.core.social.dto.ProfileResponse;
import ai.openapk.core.social.dto.SocialUserSummary;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.List;
import java.util.UUID;

/**
 * Anonymous read endpoints for the /community feed. Mounted under
 * /api/community/** which is permitted in {@link ai.openapk.core.config.SecurityConfig}
 * without auth. Feed listings are split per project kind so openapk.ai
 * shows only APK reports and openbin.ai shows only BIN — the split-per-
 * product decision made during slim community v1 scoping.
 *
 * <p>Single-report read + abuse-report POST are kind-agnostic and live
 * at /api/community/reports/{id} so the same shareable URL works
 * regardless of which frontend the user lands on.
 */
@RestController
@RequestMapping("/api/community")
public class CommunityController {

    private final CommunityService service;
    private final SocialService social;
    private final CommentsService comments;
    private final CurrentUserService currentUser;
    private final boolean selfHosted;
    private final CommunityMixedFeedService mixedFeed;

    public CommunityController(CommunityService service, SocialService social,
                               CommentsService comments, CurrentUserService currentUser,
                               @Value("${openapk.web.self-hosted:false}") boolean selfHosted,
                               CommunityMixedFeedService mixedFeed) {
        this.mixedFeed = mixedFeed;
        this.service = service;
        this.social = social;
        this.comments = comments;
        this.currentUser = currentUser;
        this.selfHosted = selfHosted;
    }

    /**
     * APK reports feed. Returns the latest published APK community
     * reports for openapk.ai. Filters are all optional; combine them
     * freely. {@code sha256} short-circuits everything else when present
     * (a binary hash is an exact identity). {@code sort=trending} ranks
     * by upvotes desc (recency as tiebreaker); default is chronological.
     */
    @GetMapping("/apk/reports")
    public List<CommunityReportSummary> apkFeed(
            @RequestParam(value = "q", required = false) String q,
            @RequestParam(value = "malware_type", required = false) String malwareType,
            @RequestParam(value = "tag", required = false) List<String> tags,
            @RequestParam(value = "sha256", required = false) String sha256,
            @RequestParam(value = "sort", required = false) String sort,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        return service.feed(ProjectKind.APK, q, malwareType, tags, sha256, sort, page, size);
    }

    /**
     * The mixed feed: community reports for {@code kind} AND blog posts
     * (shared by both apps), newest first or most upvoted. {@code type}
     * narrows to {@code reports} or {@code posts}; default {@code all}.
     * Same filter params as the report feeds.
     */
    @GetMapping("/{kind}/feed")
    public List<ai.openapk.core.reports.dto.CommunityFeedItem> mixedFeed(
            @org.springframework.web.bind.annotation.PathVariable("kind") String kindStr,
            @RequestParam(value = "type", defaultValue = "all") String type,
            @RequestParam(value = "q", required = false) String q,
            @RequestParam(value = "malware_type", required = false) String malwareType,
            @RequestParam(value = "tag", required = false) List<String> tags,
            @RequestParam(value = "sha256", required = false) String sha256,
            @RequestParam(value = "sort", required = false) String sort,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        ProjectKind kind = switch (kindStr.toLowerCase(java.util.Locale.ROOT)) {
            case "apk" -> ProjectKind.APK;
            case "bin" -> ProjectKind.BIN;
            default -> throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.NOT_FOUND, "unknown feed");
        };
        return mixedFeed.feed(kind, type, q, malwareType, tags, sha256, sort, page, size,
                currentUser.currentOrNull());
    }

    /** BIN reports feed — same as apkFeed but for openbin.ai. */
    @GetMapping("/bin/reports")
    public List<CommunityReportSummary> binFeed(
            @RequestParam(value = "q", required = false) String q,
            @RequestParam(value = "malware_type", required = false) String malwareType,
            @RequestParam(value = "tag", required = false) List<String> tags,
            @RequestParam(value = "sha256", required = false) String sha256,
            @RequestParam(value = "sort", required = false) String sort,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        return service.feed(ProjectKind.BIN, q, malwareType, tags, sha256, sort, page, size);
    }

    /**
     * Public author profile + that user's community-published reports for
     * the requested product kind. Anonymous-readable; the response's
     * {@code amFollowing} field is always false for unauthenticated
     * callers. Kept under {@code /api/community} (anonymous-permitted)
     * rather than {@code /api/social} so signed-out visitors can land on
     * a researcher's page from a shared link.
     */
    @GetMapping("/users/{userId}/profile/{kind}")
    public ProfileResponse profile(
            @PathVariable("userId") UUID userId,
            @PathVariable("kind") String kindStr
    ) {
        ProjectKind kind = ProjectKind.valueOf(kindStr.toUpperCase(java.util.Locale.ROOT));
        return social.profile(userId, currentUser.currentOrNull(), kind);
    }

    /**
     * People who follow {@code userId}, newest follow first. Anonymous-
     * readable; per-row {@code amFollowing} reflects whether the *viewer*
     * follows that row's user (always false when unauthenticated). Not
     * kind-scoped — follow is a user-level relationship, not per-product.
     */
    @GetMapping("/users/{userId}/followers")
    public List<SocialUserSummary> followers(
            @PathVariable("userId") UUID userId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "40") int size
    ) {
        return social.followersOf(userId, currentUser.currentOrNull(), page, size);
    }

    /** People {@code userId} follows; mirror of {@link #followers}. */
    @GetMapping("/users/{userId}/following")
    public List<SocialUserSummary> following(
            @PathVariable("userId") UUID userId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "40") int size
    ) {
        return social.followingOf(userId, currentUser.currentOrNull(), page, size);
    }

    /**
     * Researcher search — case-insensitive substring over display name +
     * the username half of email, across all registered users (publishers
     * rank first). Anonymous-readable (per-row {@code amFollowing} is
     * always false for unauthenticated callers).
     */
    @GetMapping("/users/search")
    public List<SocialUserSummary> searchUsers(
            @RequestParam("q") String q,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        return social.searchUsers(q, currentUser.currentOrNull(), page, size);
    }

    /**
     * Single published report, kind-agnostic. 404 for unpublished or
     * missing reports — intentionally identical responses so anonymous
     * probing can't distinguish "private" from "doesn't exist".
     */
    @GetMapping("/reports/{id}")
    public CommunityReportDetail read(@PathVariable("id") UUID id) {
        return service.read(id);
    }

    /**
     * Thread of comments on a community-published report. Anonymous-readable
     * with opportunistic personalization — the {@code mine} flag on each
     * comment is true only when the caller authenticated as that comment's
     * author. Posting + deleting comments lives on {@code /api/social/...}
     * since those operations require auth.
     */
    @GetMapping("/reports/{id}/comments")
    public List<CommentResponse> reportComments(
            @PathVariable("id") UUID id,
            @RequestParam(value = "sort", required = false, defaultValue = "hot") String sort) {
        return comments.list(id, currentUser.currentOrNull(), sort);
    }

    /**
     * Abuse-report flagging. Requires an account (enforced in
     * {@code SecurityConfig}) whose email is verified: the flag emails the
     * operator, and a verified account is what makes a flood of them cost
     * something and be bannable. Self-hosted installs often run without
     * email verification, so the verified check is skipped there.
     *
     * <p>Always 204 once past those gates — we don't leak whether the email
     * actually went out (or was throttled), both as a courtesy to ops and to
     * avoid handing a malicious flagger a reliable probe.
     */
    @PostMapping("/reports/{id}/abuse")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void abuse(@PathVariable("id") UUID id, @Valid @RequestBody AbuseReportRequest req,
                      @AuthenticationPrincipal Jwt jwt) {
        if (!emailVerifiedEnough(jwt, selfHosted)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "verify your email address before reporting content");
        }
        service.reportAbuse(id, req, currentUser.current());
    }

    /**
     * Keycloak stamps {@code email_verified} on every token. Only an explicit
     * {@code false} is refused: a realm whose tokens omit the claim has made
     * its own arrangements, and refusing there would lock everyone out.
     */
    public static boolean emailVerifiedEnough(Jwt jwt, boolean selfHosted) {
        if (selfHosted) return true;
        return !Boolean.FALSE.equals(jwt.getClaimAsBoolean("email_verified"));
    }

    /**
     * Anonymous-readable screenshot for a community-published report. The
     * shape mirrors {@link ai.openapk.core.media.MediaController#get} but
     * for the public path: no Bearer required, scoped to filenames the
     * report actually references. For S3 we 302 straight to a presigned URL
     * (works fine for {@code <img src>} since no Authorization header is
     * carried). For the fs backend we stream bytes directly.
     */
    @GetMapping("/reports/{reportId}/media/{filename}")
    public ResponseEntity<?> media(
            @PathVariable("reportId") UUID reportId,
            @PathVariable("filename") String filename
    ) {
        MediaService.Resolved resolved = service.resolveMedia(reportId, filename);
        if (resolved instanceof MediaService.Resolved.Presigned p) {
            URI url = p.url();
            return ResponseEntity.status(HttpStatus.FOUND)
                    .header(HttpHeaders.LOCATION, url.toString())
                    .header(HttpHeaders.CACHE_CONTROL, "public, max-age=300")
                    .build();
        }
        var path = ((MediaService.Resolved.Local) resolved).path();
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=3600")
                .body(new FileSystemResource(path));
    }
}
