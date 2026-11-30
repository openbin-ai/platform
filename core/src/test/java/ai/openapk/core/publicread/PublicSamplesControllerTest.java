package ai.openapk.core.publicread;

import ai.openapk.core.projects.Project;
import ai.openapk.core.projects.ProjectKind;
import ai.openapk.core.projects.ProjectRepository;
import ai.openapk.core.projects.ProjectStatus;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PublicSamplesControllerTest {

    private static Project project(UUID id, ProjectKind kind, ProjectStatus status) {
        Project p = mock(Project.class);
        when(p.getId()).thenReturn(id);
        when(p.getKind()).thenReturn(kind);
        when(p.getStatus()).thenReturn(status);
        when(p.getName()).thenReturn("crackme");
        return p;
    }

    @Test
    void onlyForkableSamplesAreListed() {
        UUID ok = UUID.randomUUID(), notPublic = UUID.randomUUID(),
                apk = UUID.randomUUID(), failed = UUID.randomUUID();
        // Built before the stubbing below: creating a mock inside thenReturn(...)
        // trips Mockito's unfinished-stubbing check.
        Project okP = project(ok, ProjectKind.BIN, ProjectStatus.READY);
        Project apkP = project(apk, ProjectKind.APK, ProjectStatus.READY);
        Project failedP = project(failed, ProjectKind.BIN, ProjectStatus.FAILED);
        ProjectRepository repo = mock(ProjectRepository.class);
        when(repo.findByIdAndPublicReadAtIsNotNull(ok)).thenReturn(Optional.of(okP));
        when(repo.findByIdAndPublicReadAtIsNotNull(notPublic)).thenReturn(Optional.empty());
        when(repo.findByIdAndPublicReadAtIsNotNull(apk)).thenReturn(Optional.of(apkP));
        when(repo.findByIdAndPublicReadAtIsNotNull(failed)).thenReturn(Optional.of(failedP));

        var controller = new PublicSamplesController(repo,
                notPublic + "," + apk + " , " + ok + "," + failed);

        assertThat(controller.samples()).extracting(PublicSamplesController.Sample::id).containsExactly(ok);
    }

    @Test
    void blankAndMalformedIdsAreIgnored() {
        UUID a = UUID.randomUUID();
        assertThat(PublicSamplesController.parse(null)).isEmpty();
        assertThat(PublicSamplesController.parse("  ")).isEmpty();
        assertThat(PublicSamplesController.parse("nope, " + a + ",," + a)).isEqualTo(List.of(a));
    }
}
