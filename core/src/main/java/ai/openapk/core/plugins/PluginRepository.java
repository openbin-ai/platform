package ai.openapk.core.plugins;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PluginRepository extends JpaRepository<Plugin, String> {

    /** The public listing. {@code like} is a lower-cased LIKE pattern with \ as its escape. */
    @Query(value = """
            SELECT p FROM Plugin p JOIN FETCH p.current v JOIN FETCH p.owner
            WHERE p.takenDownAt IS NULL AND v.searchText LIKE :like ESCAPE '\\'
            """, countQuery = """
            SELECT COUNT(p) FROM Plugin p JOIN p.current v
            WHERE p.takenDownAt IS NULL AND v.searchText LIKE :like ESCAPE '\\'
            """)
    Page<Plugin> search(@Param("like") String like, Pageable page);

    /** Serializes everything that changes a plugin or its versions. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Plugin p WHERE p.id = :id")
    Optional<Plugin> lock(@Param("id") String id);

    List<Plugin> findByOwnerIdOrderById(UUID ownerId);

    /** Race-safe claim: a no-op when someone else got the id first. */
    @Modifying
    @Query(value = "INSERT INTO plugins (id, owner_id) VALUES (:id, :owner) ON CONFLICT (id) DO NOTHING", nativeQuery = true)
    void insertIfAbsent(@Param("id") String id, @Param("owner") UUID owner);

    @Modifying
    @Query(value = "UPDATE plugins SET downloads = downloads + 1 WHERE id = :id", nativeQuery = true)
    void countDownload(@Param("id") String id);

    /** One submission at a time per account, so the pending cap can't be raced. */
    @Query(value = "SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtextextended('plugin-submit:' || :user, 0))) l", nativeQuery = true)
    Integer lockSubmitter(@Param("user") String user);
}
