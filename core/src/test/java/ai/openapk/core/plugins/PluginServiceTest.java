package ai.openapk.core.plugins;

import ai.openapk.core.auth.User;
import ai.openapk.core.auth.UserRepository;
import ai.openapk.core.config.OpenApkProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * The marketplace rules against real Postgres (same database as
 * CtfServiceTest), with each service call in its own committed transaction as
 * in production. Ids are random, so runs don't meet each other's rows.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=${OPENAPK_TEST_DB_URL:jdbc:postgresql://localhost:5432/openapk_test}",
        "spring.datasource.username=openapk",
        "spring.datasource.password=openapk",
        "spring.jpa.hibernate.ddl-auto=none",
        "spring.flyway.enabled=true",
})
@ImportAutoConfiguration(FlywayAutoConfiguration.class)
@Import({PluginService.class, PluginStore.class, BarValidator.class, PluginServiceTest.Props.class})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class PluginServiceTest {

    @TestConfiguration
    static class Props {
        @Bean
        OpenApkProperties openApkProperties() throws Exception {
            OpenApkProperties props = mock(OpenApkProperties.class);
            when(props.storage()).thenReturn(new OpenApkProperties.Storage("fs", null, null, null));
            when(props.workspace()).thenReturn(new OpenApkProperties.Workspace(Files.createTempDirectory("plugins-test").toString()));
            return props;
        }
    }

    @Autowired PluginService service;
    @Autowired UserRepository users;
    @Autowired PluginVersionRepository versions;
    @Autowired PluginRepository plugins;

    User operator, alice, bob;
    String id;

    @BeforeEach
    void setUp() {
        operator = user("operator");
        alice = user("alice");
        bob = user("bob");
        id = "t" + UUID.randomUUID().toString().substring(0, 12);
    }

    private User user(String name) {
        User u = new User();
        u.setKeycloakSub("test:" + name + ":" + UUID.randomUUID());
        u.setDisplayName(name);
        return users.saveAndFlush(u);
    }

    private static MockMultipartFile file(byte[] data) {
        return new MockMultipartFile("file", "x.bar", "application/octet-stream", data);
    }

    private UUID submit(User who, String version) {
        service.submit(who, file(Bars.bar(id, version)));
        return versions.findByPluginIdAndVersion(id, version).orElseThrow().getId();
    }

    private void publish(User who, String version) {
        service.approve(operator, submit(who, version));
    }

    private static String refused(int status, Executable call) {
        var e = assertThrows(ResponseStatusException.class, call);
        assertThat(e.getStatusCode().value()).as(e.getReason()).isEqualTo(status);
        return e.getReason();
    }

    @Test
    void fromSubmissionToTakedown() throws Exception {
        byte[] bar = Bars.bar(id, "1.0.0");
        var sent = service.submit(alice, file(bar));
        assertThat(sent.status()).isEqualTo("PENDING");

        // Waiting for review: nothing about it is public.
        refused(404, () -> service.get(id));
        refused(404, () -> service.icon(id));
        refused(404, () -> service.download(id, "1.0.0", true));
        assertThat(service.list(id, "new", 0, 24).items()).isEmpty();
        assertThat(service.mine(alice).getFirst().versions().getFirst().status()).isEqualTo("PENDING");

        var row = service.pending().stream().filter(r -> r.id().equals(id)).findFirst().orElseThrow();
        assertThat(row.firstSubmission()).isTrue();
        assertThat(service.reviewFiles(row.versionId())).extracting("path").contains("server/server.py");
        assertThat(service.reviewText(row.versionId(), "server/server.py").text()).contains("print");
        refused(400, () -> service.reviewText(row.versionId(), "icon.png"));
        service.approve(operator, row.versionId());
        refused(409, () -> service.reject(operator, row.versionId(), "late"));

        var page = service.list("DEMO DEVICE", "new", 0, 50);
        assertThat(page.items()).anyMatch(i -> i.id().equals(id));
        var detail = service.get(id);
        assertThat(detail.summary().version()).isEqualTo("1.0.0");
        assertThat(detail.summary().access()).containsExactly("read", "transmit");
        assertThat(detail.summary().author().displayName()).isEqualTo("alice");
        assertThat(detail.permissions()).containsExactly("Nothing real");
        assertThat(service.icon(id).bytes()).isEqualTo(Bars.PNG);

        var got = service.download(id, "1.0.0", true);
        assertThat(got.bytes()).isEqualTo(bar);
        assertThat(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(got.bytes())))
                .isEqualTo(sent.sha256()).isEqualTo(detail.versions().getFirst().sha256());
        assertThat(service.get(id).summary().downloads()).isEqualTo(1);

        // Newest by semver, not by text or by time.
        publish(alice, "1.10.0");
        publish(alice, "1.9.0");
        assertThat(service.get(id).versions()).extracting("version").containsExactly("1.10.0", "1.9.0", "1.0.0");
        assertThat(service.get(id).summary().downloads()).as("approving must not undo the count").isEqualTo(1);

        refused(403, () -> service.yank(bob, id, "1.10.0", "x"));
        service.yank(alice, id, "1.10.0", "bricks\u001b[2J devices");
        assertThat(service.get(id).summary().version()).isEqualTo("1.9.0");
        assertThat(refused(410, () -> service.download(id, "1.10.0", true))).contains("bricks [2J devices");
        service.yank(alice, id, "1.9.0", null);
        service.yank(alice, id, "1.0.0", null);
        assertThat(service.get(id).summary().version()).isNull();
        assertThat(service.list(id, "new", 0, 24).items()).isEmpty();

        publish(alice, "2.0.0");
        service.takeDown(operator, id, "It steals keys.");
        assertThat(refused(410, () -> service.get(id))).isEqualTo("It steals keys.");
        refused(410, () -> service.download(id, "2.0.0", true));
        refused(410, () -> service.icon(id));
        assertThat(service.list(id, "new", 0, 24).items()).isEmpty();
        refused(403, () -> submit(alice, "2.0.1"));
        service.restore(operator, id);
        assertThat(service.get(id).summary().version()).isEqualTo("2.0.0");
    }

    @Test
    void anIdBelongsToItsPublisher() {
        UUID first = submit(alice, "1.0.0");
        refused(403, () -> submit(bob, "1.0.0"));
        refused(409, () -> submit(alice, "1.0.0"));
        service.reject(operator, first, "No README.");
        assertThat(service.mine(alice).getFirst().versions().getFirst().reviewNote()).isEqualTo("No README.");

        // A rejected version can be sent again, as a new row: an approval of the old one goes nowhere.
        UUID second = submit(alice, "1.0.0");
        assertThat(second).isNotEqualTo(first);
        refused(404, () -> service.approve(operator, first));
        service.reject(operator, second, "Still no README.");

        // Nothing of alice's is public or pending, so the id is free again.
        publish(bob, "0.1.0");
        assertThat(service.mine(alice)).isEmpty();
        assertThat(service.get(id).summary().author().displayName()).isEqualTo("bob");
        refused(403, () -> submit(alice, "3.0.0"));
    }

    @Test
    void reservedIdsAreForTheOperator() {
        String reserved = "binny-" + id;
        refused(403, () -> service.submit(alice, file(Bars.bar(reserved, "1.0.0"))));
        assertThat(service.publishOfficial(operator, file(Bars.bar(reserved, "1.0.0"))).status()).isEqualTo("APPROVED");
        assertThat(service.get(reserved).summary().official()).isTrue();
        assertThat(service.submit(operator, file(Bars.bar(reserved, "1.0.1"))).status()).isEqualTo("PENDING");
        refused(403, () -> service.submit(alice, file(Bars.bar(reserved, "1.0.2"))));
    }

    @Test
    void invalidUploadsSayWhyAndLeaveNothing() {
        assertThat(refused(400, () -> service.submit(alice, file("nope".getBytes())))).contains("not a .bar file");
        refused(400, () -> service.submit(alice, file(Bars.bar(id, "1.0"))));
        assertThat(service.mine(alice)).isEmpty();
        assertThat(plugins.findById(id)).isEmpty();
    }

    @Test
    void searchTreatsWildcardsAsText() {
        publish(alice, "1.0.0");
        assertThat(service.list("100% device", "downloads", 0, 50).total()).isPositive();
        assertThat(service.list(id + "%", "downloads", 0, 50).total()).isZero();
        assertThat(service.list("t_" + id.substring(2), "downloads", 0, 50).total()).isZero();
        assertThat(service.list("\\", "downloads", -3, 999).size()).isEqualTo(PluginService.MAX_PAGE);
    }

    @Test
    void simultaneousSubmissionsGetOneWinnerAndRespectTheCap() throws Exception {
        assertThat(successes(2, i -> () -> submit(i == 0 ? alice : bob, "1.0.0"))).isEqualTo(1);

        User carol = user("carol");
        String base = id.substring(0, 10);
        int ok = successes(PluginService.MAX_PENDING + 5,
                i -> () -> service.submit(carol, file(Bars.bar(base + "-" + i, "1.0.0"))));
        assertThat(ok).isEqualTo(PluginService.MAX_PENDING);
    }

    @Test
    void simultaneousDownloadsAreAllCounted() throws Exception {
        publish(alice, "1.0.0");
        assertThat(successes(20, i -> () -> service.download(id, "1.0.0", true))).isEqualTo(20);
        assertThat(service.get(id).summary().downloads()).isEqualTo(20);
    }

    private static int successes(int n, java.util.function.IntFunction<Callable<?>> call) throws Exception {
        AtomicInteger ok = new AtomicInteger();
        try (var pool = Executors.newFixedThreadPool(8)) {
            for (int i = 0; i < n; i++) {
                Callable<?> c = call.apply(i);
                pool.submit(() -> {
                    c.call();
                    return ok.incrementAndGet();
                });
            }
        }
        return ok.get();
    }
}
