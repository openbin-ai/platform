package ai.openapk.core.plugins;

import ai.openapk.core.auth.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** A plugin id and who holds it. Everything shown about it comes from a version. */
@Entity
@Table(name = "plugins")
@Getter
@Setter
@NoArgsConstructor
public class Plugin {

    @Id
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    /** Published by OpenBin itself. Only the operator can set it. */
    @Column(nullable = false)
    private boolean official;

    /** Counted in SQL (PluginRepository.countDownload); never written from here, or a flush would undo counts. */
    @Column(nullable = false, insertable = false, updatable = false)
    private long downloads;

    /** Highest approved version that isn't yanked; null = not listed. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "current_version_id")
    private PluginVersion current;

    @Column(name = "taken_down_at")
    private Instant takenDownAt;

    @Column(name = "takedown_reason")
    private String takedownReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
