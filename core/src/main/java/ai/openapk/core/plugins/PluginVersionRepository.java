package ai.openapk.core.plugins;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PluginVersionRepository extends JpaRepository<PluginVersion, UUID> {

    List<PluginVersion> findByPluginId(String pluginId);

    List<PluginVersion> findByPluginIdIn(Collection<String> pluginIds);

    Optional<PluginVersion> findByPluginIdAndVersion(String pluginId, String version);

    long countBySubmittedByIdAndStatus(UUID userId, PluginVersion.Status status);

    @Query("SELECT v FROM PluginVersion v JOIN FETCH v.plugin JOIN FETCH v.submittedBy "
            + "WHERE v.status = ai.openapk.core.plugins.PluginVersion.Status.PENDING ORDER BY v.submittedAt")
    List<PluginVersion> findPending();
}
