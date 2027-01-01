package ai.openapk.core.reports;

import ai.openapk.core.projects.ProjectKind;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectReportRepository extends JpaRepository<ProjectReport, UUID> {

    Optional<ProjectReport> findByProjectId(UUID projectId);

    /** Id and last change of every community-published report, for the sitemap. */
    @Query("""
        SELECT r.id, r.updatedAt FROM ProjectReport r
        WHERE r.communityPublishedAt IS NOT NULL AND r.project.kind IN :kinds
        ORDER BY r.communityPublishedAt DESC
    """)
    List<Object[]> findSitemapRows(@Param("kinds") Collection<ProjectKind> kinds, Pageable pageable);
}
