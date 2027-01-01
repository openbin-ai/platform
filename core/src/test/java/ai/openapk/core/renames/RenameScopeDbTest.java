package ai.openapk.core.renames;

import ai.openapk.core.analysis.LlmInvoker;
import ai.openapk.core.auth.User;
import ai.openapk.core.auth.UserRepository;
import ai.openapk.core.credentials.LlmCredentialRepository;
import ai.openapk.core.projects.Project;
import ai.openapk.core.projects.ProjectAccessGuard;
import ai.openapk.core.projects.ProjectRepository;
import ai.openapk.core.projects.analysis.BinaryAnalysisLoader;
import ai.openapk.core.projects.storage.ProjectStorage;
import ai.openapk.core.renames.dto.ApplyRenamesRequest;
import ai.openapk.core.renames.dto.ManualRenameRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Accepting and undoing APK renames touches one row, not every row with that name. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=${OPENAPK_TEST_DB_URL:jdbc:postgresql://localhost:5432/openapk_test}",
        "spring.datasource.username=openapk",
        "spring.datasource.password=openapk",
        "spring.docker.compose.enabled=false",
        "spring.flyway.enabled=true",
})
@ImportAutoConfiguration(FlywayAutoConfiguration.class)
class RenameScopeDbTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired ProjectRenameRepository renames;

    private User user;
    private Project project;
    private UUID pid;
    private RenameService service;

    @BeforeEach
    void seed() {
        user = new User();
        user.setKeycloakSub(UUID.randomUUID().toString());
        users.saveAndFlush(user);
        project = project();
        pid = project.getId();
        ProjectAccessGuard guard = mock(ProjectAccessGuard.class, inv ->
                Project.class.equals(inv.getMethod().getReturnType()) ? project : RETURNS_DEFAULTS.answer(inv));
        service = new RenameService(projects, renames, mock(LlmCredentialRepository.class), mock(ProjectStorage.class),
                mock(LlmInvoker.class), new ObjectMapper(), mock(BinaryAnalysisLoader.class), guard);
    }

    @Test
    void acceptingAShortNameOnlyChangesItsOwnFile() {
        var x = suggestion(project, "a", "UserManager", "p/X.java");
        suggestion(project, "a", "Crypto", "p/Y.java");
        service.apply(user, pid, new ApplyRenamesRequest(null, List.of(x.getId())));
        renames.flush();
        var r = service.renamer(pid);
        assertEquals("UserManager", r.display("p/X.java", "a"));
        assertEquals("a", r.display("p/Y.java", "a"), "the other file's suggestion is still pending");
    }

    @Test
    void acceptingALongNameIsProjectWide() {
        var x = suggestion(project, "C0123a", "LoginActivity", "p/X.java");
        service.apply(user, pid, new ApplyRenamesRequest(null, List.of(x.getId())));
        assertEquals("LoginActivity", service.renamer(pid).display("p/Y.java", "C0123a"));
    }

    @Test
    void acceptingOverAManualRenameReplacesItInsteadOfClashing() {
        service.manualRename(user, pid, new ManualRenameRequest("a", "Mine", "symbol", "file:p/X.java"));
        var x = suggestion(project, "a", "Theirs", "p/X.java");
        service.apply(user, pid, new ApplyRenamesRequest(null, List.of(x.getId())));
        renames.flush();
        assertEquals("Theirs", service.renamer(pid).display("p/X.java", "a"));
        assertEquals(1, renames.findAllByProjectIdAndOriginal(pid, "a").size());
    }

    @Test
    void undoRemovesOneFilesRename() {
        var x = service.manualRename(user, pid, new ManualRenameRequest("a", "One", "symbol", "file:p/X.java"));
        service.manualRename(user, pid, new ManualRenameRequest("a", "Two", "symbol", "file:p/Y.java"));
        service.remove(user, pid, x.id());
        renames.flush();
        assertEquals("a", service.renamer(pid).display("p/X.java", "a"));
        assertEquals("Two", service.renamer(pid).display("p/Y.java", "a"));
    }

    @Test
    void anotherProjectsRowsAreOutOfReach() {
        var foreign = suggestion(project(), "a", "X", "p/X.java");
        assertThrows(ResponseStatusException.class, () -> service.remove(user, pid, foreign.getId()));
        assertTrue(service.apply(user, pid, new ApplyRenamesRequest(null, List.of(foreign.getId()))).isEmpty());
        assertEquals(RenameStatus.SUGGESTED, foreign.getStatus());
    }

    private Project project() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO projects (id, user_id, kind, original_filename, name, size_bytes, "
                + "sha256, status, workflow_status, analysis_mode, created_at) "
                + "VALUES (?, ?, 'APK', 'a.apk', 'a.apk', 1, repeat('0', 64), 'READY', 'NEW', 'MALWARE', now())", id, user.getId());
        return projects.findById(id).orElseThrow();
    }

    private ProjectRename suggestion(Project p, String original, String suggested, String path) {
        var r = new ProjectRename();
        r.setProject(p);
        r.setOriginal(original);
        r.setSuggested(suggested);
        r.setScope("class");
        r.setConfidence("high");
        r.setSourcePath(path);
        r.setStatus(RenameStatus.SUGGESTED);
        return renames.saveAndFlush(r);
    }
}
