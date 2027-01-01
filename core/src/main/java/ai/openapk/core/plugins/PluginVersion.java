package ai.openapk.core.plugins;

import ai.openapk.core.auth.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/** One uploaded .bar. Its content never changes; only its review state does. */
@Entity
@Table(name = "plugin_versions")
@Getter
@Setter
@NoArgsConstructor
public class PluginVersion {

    public enum Status { PENDING, APPROVED, REJECTED }

    /** Assigned before the upload is stored, because it is the storage key too. */
    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "plugin_id", nullable = false)
    private Plugin plugin;

    @Column(nullable = false)
    private String version;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status;

    @Column(nullable = false)
    private String sha256;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String description;

    @Column(name = "search_text", nullable = false)
    private String searchText;

    /** {@link BarValidator.Listing}. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "listing_jsonb", nullable = false)
    private String listingJson;

    @Column
    private String readme;

    /** MIME type of the stored icon; null = it ships none. */
    @Column(name = "icon_type")
    private String iconType;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "submitted_by", nullable = false)
    private User submittedBy;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private User reviewedBy;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "review_note")
    private String reviewNote;

    @Column(name = "yanked_at")
    private Instant yankedAt;

    @Column(name = "yank_reason")
    private String yankReason;

    public String filename() {
        return plugin.getId() + "-" + version + ".bar";
    }
}
