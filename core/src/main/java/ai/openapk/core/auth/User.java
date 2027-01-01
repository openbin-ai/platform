package ai.openapk.core.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "keycloak_sub", nullable = false, unique = true)
    private String keycloakSub;

    @Column
    private String email;

    @Column(name = "display_name")
    private String displayName;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    /**
     * Version string of the TOS the user has accepted. Compared against
     * {@code openapk.tos.current-version} in {@code TosAcceptanceFilter};
     * mismatch (or null) trips a 412 on protected endpoints. Bumped when
     * material TOS terms change so every account must re-accept before
     * the next API call lands.
     */
    @Column(name = "tos_accepted_version")
    private String tosAcceptedVersion;

    @Column(name = "tos_accepted_at")
    private Instant tosAcceptedAt;

    /**
     * Global "credit me publicly" flag. When false, the user is omitted from
     * the public contributor byline of reports they helped with (their work
     * still counts internally). Defaults true. The project OWNER is exempt —
     * publishing to the community feed is their explicit act.
     */
    @Column(name = "credit_publicly", nullable = false)
    private boolean creditPublicly = true;

    // ─── public profile ─────────────────────────────────────────────────
    // Researchers want to be findable off-platform; a byline with no way to
    // follow the person is a dead end. Handles are stored BARE (no @, no URL)
    // and the frontend builds the link, so a stored value can never carry its
    // own scheme. See V40.

    @Column(name = "bio")
    private String bio;

    @Column(name = "website_url")
    private String websiteUrl;

    /** GitHub username, without the @ or any URL. */
    @Column(name = "github_user")
    private String githubUser;

    /** X/Twitter handle, without the @. */
    @Column(name = "x_user")
    private String xUser;

    @Column(name = "mastodon_url")
    private String mastodonUrl;

    @Column(name = "linkedin_url")
    private String linkedinUrl;

    /**
     * Who may open a direct message with this user: EVERYONE | FOLLOWING
     * (only people this user follows) | NOBODY. See V43 and
     * {@link ai.openapk.core.dm.DmPolicy}.
     */
    @Column(name = "dm_policy", nullable = false)
    private String dmPolicy = "EVERYONE";

    /**
     * Operated by an AI agent. Labelled publicly, and may draft blog posts but
     * not publish them (BlogService). Not updatable through JPA, so a stale
     * entity flush can't clear it.
     */
    @Column(name = "is_bot", nullable = false, updatable = false)
    private boolean bot;

    @PrePersist
    void prePersist() {
        var now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (lastSeenAt == null) lastSeenAt = now;
    }
}
