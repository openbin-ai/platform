package ai.openapk.core.publicread;

import ai.openapk.core.projects.Project;
import ai.openapk.core.projects.ProjectKind;
import ai.openapk.core.projects.ProjectRepository;
import ai.openapk.core.projects.ProjectStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * {@code GET /api/public/samples}: the operator-picked "try a sample"
 * projects a brand-new user can fork instead of installing the CLI first.
 *
 * <p>The ids come from {@code openapk.web.sample-project-ids}. An id only
 * appears here while its project is forkable by a stranger: public-read,
 * BIN and READY (the same conditions {@code ProjectService.fork} enforces),
 * so the web app never offers a button that would 404. An unset list, a
 * typo, or a sample that was made private again all degrade to an empty
 * array and the UI hides the entry point.
 */
@RestController
public class PublicSamplesController {

    public record Sample(UUID id, String name, String description,
                         String arch, String executableFormat, long sizeBytes) {}

    private final ProjectRepository projects;
    private final List<UUID> sampleIds;

    public PublicSamplesController(ProjectRepository projects,
                                   @Value("${openapk.web.sample-project-ids:}") String sampleIds) {
        this.projects = projects;
        this.sampleIds = parse(sampleIds);
    }

    @GetMapping("/api/public/samples")
    public List<Sample> samples() {
        List<Sample> out = new ArrayList<>();
        for (UUID id : sampleIds) {
            projects.findByIdAndPublicReadAtIsNotNull(id)
                    .filter(p -> p.getKind() == ProjectKind.BIN && p.getStatus() == ProjectStatus.READY)
                    .map(PublicSamplesController::toSample)
                    .ifPresent(out::add);
        }
        return out;
    }

    private static Sample toSample(Project p) {
        return new Sample(p.getId(), p.getName(), p.getDescription(),
                p.getArch(), p.getExecutableFormat(), p.getSizeBytes());
    }

    /** Comma-separated UUIDs; blanks and malformed entries are skipped, order kept. */
    static List<UUID> parse(String raw) {
        List<UUID> ids = new ArrayList<>();
        if (raw == null) return ids;
        for (String part : raw.split(",")) {
            String s = part.trim();
            if (s.isEmpty()) continue;
            try {
                UUID id = UUID.fromString(s);
                if (!ids.contains(id)) ids.add(id);
            } catch (IllegalArgumentException ignored) {
                // A bad id in config must not take the endpoint down.
            }
        }
        return ids;
    }
}
