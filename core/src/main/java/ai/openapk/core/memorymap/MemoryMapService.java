package ai.openapk.core.memorymap;

import ai.openapk.core.auth.User;
import ai.openapk.core.memorymap.MemoryMapValidator.InvalidMemoryMap;
import ai.openapk.core.projects.Project;
import ai.openapk.core.projects.ProjectAccessGuard;
import ai.openapk.core.projects.ProjectKind;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * A project's memory map: readable by every roster member, writable by
 * editors, same 404-on-no-access convention as highlights and scripts.
 * Stored as one validated JSON document per project.
 */
@Service
public class MemoryMapService {

    /** Largest request body accepted for a save. A full-size map is well under this. */
    static final int MAX_BODY_BYTES = 2 * 1024 * 1024;
    /** Saves per user per minute. The editor saves on explicit actions, never per keystroke. */
    static final int WRITES_PER_MINUTE = 20;

    private static final String EMPTY_JSON = "{\"regions\":[],\"source\":null}";

    private final JdbcTemplate jdbc;
    private final ProjectAccessGuard guard;
    private final ObjectMapper mapper;
    private final Map<UUID, Deque<Long>> writes = new HashMap<>();

    public MemoryMapService(JdbcTemplate jdbc, ProjectAccessGuard guard, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.guard = guard;
        this.mapper = mapper;
    }

    /** The stored document as JSON text, or an empty map when none was saved. */
    @Transactional(readOnly = true)
    public String get(User caller, UUID projectId) {
        guard.requireRead(caller, projectId);
        List<String> rows = jdbc.queryForList(
                "SELECT map_jsonb::text FROM project_memory_maps WHERE project_id = ?", String.class, projectId);
        return rows.isEmpty() ? EMPTY_JSON : rows.get(0);
    }

    /**
     * Replace the project's map with {@code body}. The body arrives as raw
     * bytes, already length-capped by the controller, so nothing larger than
     * {@link #MAX_BODY_BYTES} is ever parsed.
     */
    @Transactional
    public String put(User caller, UUID projectId, byte[] body) {
        Project project = guard.requireEdit(caller, projectId);
        if (project.getKind() != ProjectKind.BIN) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "memory maps apply to binary projects only");
        }
        rateLimit(caller.getId());

        MemoryMapDoc doc;
        try {
            doc = MemoryMapValidator.validate(mapper.readValue(body, MemoryMapDoc.class));
        } catch (InvalidMemoryMap e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (RuntimeException e) {
            // Malformed JSON or wrong types. Jackson's message can echo input; keep ours fixed.
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "memory map is not valid JSON of the expected shape");
        }

        // Stored re-serialized from the validated records, so unknown fields
        // and anything the validator normalized never reach the database.
        String json = mapper.writeValueAsString(doc);
        jdbc.update("""
                INSERT INTO project_memory_maps (project_id, map_jsonb, region_count, register_count, updated_by, updated_at)
                VALUES (?, ?::jsonb, ?, ?, ?, now())
                ON CONFLICT (project_id) DO UPDATE
                   SET map_jsonb = EXCLUDED.map_jsonb,
                       region_count = EXCLUDED.region_count,
                       register_count = EXCLUDED.register_count,
                       updated_by = EXCLUDED.updated_by,
                       updated_at = now()
                """, projectId, json, doc.regions().size(), MemoryMapValidator.registerCount(doc), caller.getId());
        return json;
    }

    @Transactional
    public void delete(User caller, UUID projectId) {
        guard.requireEdit(caller, projectId);
        jdbc.update("DELETE FROM project_memory_maps WHERE project_id = ?", projectId);
    }

    /** Sliding one-minute window per user; 429 when exceeded. In-memory, so per node: a brake. */
    private void rateLimit(UUID userId) {
        long now = System.currentTimeMillis();
        synchronized (writes) {
            if (writes.size() > 10_000) writes.clear();
            Deque<Long> log = writes.computeIfAbsent(userId, k -> new ArrayDeque<>());
            while (!log.isEmpty() && log.peekFirst() <= now - 60_000) log.pollFirst();
            if (log.size() >= WRITES_PER_MINUTE) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "too many memory map saves, wait a minute");
            }
            log.addLast(now);
        }
    }
}
