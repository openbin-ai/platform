package ai.openapk.core.plugins;

import ai.openapk.core.auth.User;
import ai.openapk.core.plugins.BarValidator.Bar;
import ai.openapk.core.plugins.BarValidator.Listing;
import ai.openapk.core.plugins.PluginVersion.Status;
import ai.openapk.core.plugins.dto.PluginDtos.ArchiveFile;
import ai.openapk.core.plugins.dto.PluginDtos.ArchiveText;
import ai.openapk.core.plugins.dto.PluginDtos.Author;
import ai.openapk.core.plugins.dto.PluginDtos.Detail;
import ai.openapk.core.plugins.dto.PluginDtos.MyPlugin;
import ai.openapk.core.plugins.dto.PluginDtos.MyVersion;
import ai.openapk.core.plugins.dto.PluginDtos.Page;
import ai.openapk.core.plugins.dto.PluginDtos.PendingRow;
import ai.openapk.core.plugins.dto.PluginDtos.Submitted;
import ai.openapk.core.plugins.dto.PluginDtos.Summary;
import ai.openapk.core.plugins.dto.PluginDtos.VersionInfo;
import ai.openapk.core.plugins.dto.PluginDtos.Yanked;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * The plugin marketplace. A plugin runs on the machine of whoever installs
 * it, so nothing an author uploads is public until the operator approves that
 * exact archive, and an approved version can only be withdrawn, never
 * replaced. The server reads archives; it never runs anything from one.
 */
@Service
public class PluginService {

    private static final Logger log = LoggerFactory.getLogger(PluginService.class);

    static final int MAX_PENDING = 10;
    static final int MAX_PAGE = 50;
    private static final int MAX_REVIEW_TEXT = 1 << 20;
    private static final Duration DOWNLOAD_TTL = Duration.ofMinutes(10);
    private static final JsonMapper JSON = JsonMapper.builder().build();

    /** Ids that would pass for ours. Only {@link #publishOfficial} can claim them. */
    private static final Set<String> RESERVED = Set.of("openbin", "openapk", "binny", "flipper", "tigard");
    private static final List<String> RESERVED_PREFIXES = List.of("openbin-", "openapk-", "binny-");

    private final PluginRepository plugins;
    private final PluginVersionRepository versions;
    private final PluginStore store;
    private final BarValidator validator;
    private final EntityManager em;
    private final TransactionTemplate tx;

    public PluginService(PluginRepository plugins, PluginVersionRepository versions, PluginStore store,
                         BarValidator validator, EntityManager em, PlatformTransactionManager txManager) {
        this.plugins = plugins;
        this.versions = versions;
        this.store = store;
        this.validator = validator;
        this.em = em;
        this.tx = new TransactionTemplate(txManager);
    }

    // ---- public reads ----

    @Transactional(readOnly = true)
    public Page list(String q, String sort, int page, int size) {
        page = Math.clamp(page, 0, 100_000);
        size = Math.clamp(size, 1, MAX_PAGE);
        String term = q == null ? "" : q.strip().toLowerCase(Locale.ROOT).replace("\u0000", "");
        if (term.length() > 100) term = term.substring(0, 100);
        String like = "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        Sort order = "new".equals(sort) ? Sort.by(Sort.Order.desc("current.reviewedAt")) : Sort.by(Sort.Order.desc("downloads"));
        var found = plugins.search(like, PageRequest.of(page, size, order.and(Sort.by("id"))));
        return new Page(found.map(p -> summary(p, p.getCurrent())).getContent(), page, size, found.getTotalElements());
    }

    @Transactional(readOnly = true)
    public Detail get(String id) {
        Plugin p = visible(id);
        List<PluginVersion> approved = approved(p);
        PluginVersion shown = p.getCurrent() != null ? p.getCurrent() : approved.getFirst();
        Listing l = listing(shown);
        return new Detail(summary(p, shown), l.homepage(), l.license(), l.keywords(), l.permissions(), l.requires(),
                l.devices(), l.server(), l.tools(), l.agent(), shown.getReadme(),
                approved.stream().map(v -> new VersionInfo(v.getVersion(), v.getSha256(), v.getSizeBytes(), listing(v).minBinny(),
                        v.getReviewedAt(), v.getYankedAt() != null, v.getYankReason())).toList());
    }

    /** Exactly one of {@code redirect} and {@code bytes} is set. */
    public record Download(URI redirect, byte[] bytes, String filename, String sha256) {}

    @Transactional
    public Download download(String id, String version, boolean count) {
        Plugin p = visible(id);
        PluginVersion v = versions.findByPluginIdAndVersion(p.getId(), version)
                .filter(x -> x.getStatus() == Status.APPROVED)
                .orElseThrow(() -> notFound(id + " has no version " + version));
        if (v.getYankedAt() != null) {
            throw new ResponseStatusException(HttpStatus.GONE, id + " " + v.getVersion() + " was withdrawn by its author"
                    + (v.getYankReason() == null ? "" : ": " + v.getYankReason()));
        }
        URI url = store.presign(v.getId(), v.filename(), DOWNLOAD_TTL).orElse(null);
        byte[] bytes = url == null ? read(() -> store.bar(v.getId())) : null;
        if (count) plugins.countDownload(p.getId());
        return new Download(url, bytes, v.filename(), v.getSha256());
    }

    public record Icon(byte[] bytes, String type) {}

    @Transactional(readOnly = true)
    public Icon icon(String id) {
        Plugin p = visible(id);
        PluginVersion v = p.getCurrent() != null ? p.getCurrent() : approved(p).getFirst();
        if (v.getIconType() == null) throw notFound(id + " has no icon");
        return new Icon(read(() -> store.icon(v.getId())), v.getIconType());
    }

    // ---- publishing ----

    public Submitted submit(User user, MultipartFile file) {
        return submit(user, file, false);
    }

    /** The operator's own plugins: may claim a reserved id, and need no second look. */
    public Submitted publishOfficial(User operator, MultipartFile file) {
        return submit(operator, file, true);
    }

    private Submitted submit(User user, MultipartFile file, boolean official) {
        if (file.getSize() > BarArchive.MAX_ARCHIVE_BYTES) {
            throw bad("the file is larger than " + (BarArchive.MAX_ARCHIVE_BYTES >> 20) + " MB");
        }
        byte[] data = read(file::getBytes);
        Bar bar;
        try {
            bar = validator.validate(data);
        } catch (InvalidBarException e) {
            throw bad(e.getMessage());
        }
        String sha = sha256(data);
        UUID key = UUID.randomUUID();
        // Refuse what is already certain to be refused before storing anything.
        tx.executeWithoutResult(t -> checkClaim(plugins.findById(bar.id()).orElse(null), user, bar, official));
        try {
            store.store(key, data, bar.icon());
            List<UUID> dropped = tx.execute(t -> record(user, bar, key, sha, data.length, official));
            dropped.forEach(store::delete);
        } catch (IOException e) {
            store.delete(key);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The file couldn't be stored. Try again in a moment.", e);
        } catch (RuntimeException e) {
            store.delete(key);
            throw e;
        }
        log.info("plugin {} {} submitted by {} (official={}, sha256={})", bar.id(), bar.version(), user.getId(), official, sha);
        return new Submitted(bar.id(), bar.version(), (official ? Status.APPROVED : Status.PENDING).name(), sha,
                official ? bar.name() + " " + bar.version() + " is live."
                        : bar.name() + " " + bar.version() + " is waiting for review. It becomes public once it is approved.");
    }

    /** Saves a version and returns the storage keys of the rejected ones it replaces. */
    private List<UUID> record(User user, Bar bar, UUID key, String sha, int size, boolean official) {
        plugins.lockSubmitter(user.getId().toString());
        if (!official && versions.countBySubmittedByIdAndStatus(user.getId(), Status.PENDING) >= MAX_PENDING) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "You already have " + MAX_PENDING + " versions waiting for review. Wait for some to be reviewed first.");
        }
        plugins.insertIfAbsent(bar.id(), user.getId());
        Plugin p = plugins.lock(bar.id()).orElseThrow();
        em.refresh(p); // the early check may have loaded it before we held the lock
        checkClaim(p, user, bar, official);

        List<PluginVersion> replaced = versions.findByPluginId(p.getId()).stream()
                .filter(v -> !owns(p, user) || v.getVersion().equals(bar.version())).toList();
        versions.deleteAll(replaced);
        versions.flush();
        p.setOwner(user);
        if (official) p.setOfficial(true);

        Instant now = Instant.now();
        PluginVersion v = new PluginVersion();
        v.setId(key);
        v.setPlugin(p);
        v.setVersion(bar.version());
        v.setStatus(official ? Status.APPROVED : Status.PENDING);
        v.setSha256(sha);
        v.setSizeBytes(size);
        v.setName(bar.name());
        v.setDescription(bar.description());
        v.setSearchText(BarValidator.searchText(bar));
        v.setListingJson(JSON.writeValueAsString(bar.listing()));
        v.setReadme(bar.readme());
        v.setIconType(bar.iconType());
        v.setSubmittedBy(user);
        v.setSubmittedAt(now);
        if (official) {
            v.setReviewedBy(user);
            v.setReviewedAt(now);
        }
        em.persist(v);
        em.flush();
        refreshCurrent(p);
        return replaced.stream().map(PluginVersion::getId).toList();
    }

    private void checkClaim(Plugin p, User user, Bar bar, boolean official) {
        boolean mine = p != null && owns(p, user);
        if (!official && reserved(bar.id()) && !(mine && p.isOfficial())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "The id \"" + bar.id() + "\" is reserved. Choose another one in plugin.json.");
        }
        if (p == null) return;
        if (p.getTakenDownAt() != null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, p.getId() + " was taken down, so it can't take new versions.");
        }
        List<PluginVersion> existing = versions.findByPluginId(p.getId());
        if (!mine && existing.stream().anyMatch(v -> v.getStatus() != Status.REJECTED)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "The id \"" + p.getId() + "\" belongs to another publisher. Choose another one in plugin.json.");
        }
        if (mine && existing.stream().anyMatch(v -> v.getVersion().equals(bar.version()) && v.getStatus() != Status.REJECTED)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    p.getId() + " " + bar.version() + " already exists. Raise the version in plugin.json.");
        }
    }

    @Transactional(readOnly = true)
    public List<MyPlugin> mine(User user) {
        List<Plugin> owned = plugins.findByOwnerIdOrderById(user.getId());
        Map<String, List<PluginVersion>> byPlugin = versions.findByPluginIdIn(owned.stream().map(Plugin::getId).toList()).stream()
                .sorted(NEWEST_FIRST).collect(Collectors.groupingBy(v -> v.getPlugin().getId()));
        List<MyPlugin> out = new ArrayList<>();
        for (Plugin p : owned) {
            List<PluginVersion> all = byPlugin.getOrDefault(p.getId(), List.of());
            if (all.isEmpty()) continue;
            String name = (p.getCurrent() != null ? p.getCurrent() : all.getFirst()).getName();
            out.add(new MyPlugin(p.getId(), name, p.getDownloads(), p.getTakenDownAt() != null, all.stream()
                    .map(v -> new MyVersion(v.getVersion(), v.getStatus().name(), v.getReviewNote(), v.getSubmittedAt(), v.getYankedAt() != null))
                    .toList()));
        }
        return out;
    }

    /** Withdraws an approved version: it stays listed, marked, and can't be downloaded. There is no undo. */
    @Transactional
    public Yanked yank(User user, String id, String version, String reason) {
        Plugin p = plugins.lock(id).orElseThrow(() -> notFound("There is no plugin " + id));
        if (!owns(p, user)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the publisher of " + id + " can do that.");
        PluginVersion v = versions.findByPluginIdAndVersion(id, version).orElseThrow(() -> notFound(id + " has no version " + version));
        if (v.getStatus() != Status.APPROVED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, id + " " + version + " isn't public, so there is nothing to withdraw.");
        }
        if (v.getYankedAt() == null) {
            v.setYankedAt(Instant.now());
            v.setYankReason(note(reason));
            refreshCurrent(p);
            log.info("plugin {} {} yanked by {}", id, version, user.getId());
        }
        return new Yanked(id, version, true);
    }

    // ---- operator review ----

    @Transactional(readOnly = true)
    public List<PendingRow> pending() {
        return versions.findPending().stream().map(v -> {
            Listing l = listing(v);
            return new PendingRow(v.getId(), v.getPlugin().getId(), v.getName(), v.getVersion(), v.getDescription(),
                    author(v.getSubmittedBy()), v.getSubmittedAt(), v.getSha256(), v.getSizeBytes(),
                    approved(v.getPlugin()).isEmpty(), l.permissions(), l.tools(), l.server());
        }).toList();
    }

    /** Any version's archive, whatever its state. Operator only. */
    @Transactional(readOnly = true)
    public Download reviewDownload(UUID versionId) {
        PluginVersion v = version(versionId);
        return new Download(null, read(() -> store.bar(v.getId())), v.filename(), v.getSha256());
    }

    @Transactional(readOnly = true)
    public List<ArchiveFile> reviewFiles(UUID versionId) {
        return archive(versionId).files().stream().map(e -> new ArchiveFile(e.name(), e.size(), e.executable())).toList();
    }

    @Transactional(readOnly = true)
    public ArchiveText reviewText(UUID versionId, String path) {
        byte[] data;
        try {
            data = archive(versionId).read(path, MAX_REVIEW_TEXT, "That file is too large to show. Download the archive instead.");
        } catch (InvalidBarException e) {
            throw bad(e.getMessage());
        }
        if (data == null) throw notFound("The archive has no file " + path);
        String text = BarArchive.utf8(data);
        if (text == null || text.indexOf(0) >= 0) throw bad("That file isn't text. Download the archive instead.");
        return new ArchiveText(path, text);
    }

    @Transactional
    public void approve(User operator, UUID versionId) {
        review(operator, versionId, Status.APPROVED, null);
    }

    @Transactional
    public void reject(User operator, UUID versionId, String why) {
        String note = note(why);
        if (note == null) throw bad("Say why, so the author can fix it.");
        review(operator, versionId, Status.REJECTED, note);
    }

    private void review(User operator, UUID versionId, Status to, String note) {
        Plugin p = plugins.lock(version(versionId).getPlugin().getId()).orElseThrow();
        PluginVersion v = version(versionId);
        em.refresh(v); // it may have been reviewed while we waited for the lock
        if (v.getStatus() != Status.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That version has already been reviewed.");
        }
        v.setStatus(to);
        v.setReviewNote(note);
        v.setReviewedBy(operator);
        v.setReviewedAt(Instant.now());
        refreshCurrent(p);
        log.info("plugin {} {} {} by {}", p.getId(), v.getVersion(), to, operator.getId());
    }

    @Transactional
    public void takeDown(User operator, String id, String why) {
        String reason = note(why);
        if (reason == null) throw bad("Give a reason. People who open the plugin's page will see it.");
        Plugin p = plugins.lock(id).orElseThrow(() -> notFound("There is no plugin " + id));
        p.setTakenDownAt(Instant.now());
        p.setTakedownReason(reason);
        log.info("plugin {} taken down by {}", id, operator.getId());
    }

    @Transactional
    public void restore(User operator, String id) {
        Plugin p = plugins.lock(id).orElseThrow(() -> notFound("There is no plugin " + id));
        p.setTakenDownAt(null);
        p.setTakedownReason(null);
        log.info("plugin {} restored by {}", id, operator.getId());
    }

    @Transactional
    public void setOfficial(User operator, String id, boolean official) {
        plugins.lock(id).orElseThrow(() -> notFound("There is no plugin " + id)).setOfficial(official);
        log.info("plugin {} official={} by {}", id, official, operator.getId());
    }

    // ---- helpers ----

    private static final Comparator<PluginVersion> NEWEST_FIRST =
            Comparator.comparing((PluginVersion v) -> new SemVer(v.getVersion())).reversed();

    /** A plugin the public may know about: 404 if it never had an approved version, 410 if it was taken down. */
    private Plugin visible(String id) {
        Plugin p = plugins.findById(id).orElse(null);
        if (p == null || approved(p).isEmpty()) throw notFound("There is no plugin " + id);
        if (p.getTakenDownAt() != null) throw new ResponseStatusException(HttpStatus.GONE, p.getTakedownReason());
        return p;
    }

    private List<PluginVersion> approved(Plugin p) {
        return versions.findByPluginId(p.getId()).stream()
                .filter(v -> v.getStatus() == Status.APPROVED).sorted(NEWEST_FIRST).toList();
    }

    private void refreshCurrent(Plugin p) {
        p.setCurrent(approved(p).stream().filter(v -> v.getYankedAt() == null).findFirst().orElse(null));
    }

    private PluginVersion version(UUID id) {
        return versions.findById(id).orElseThrow(() -> notFound("That version no longer exists."));
    }

    private BarArchive archive(UUID versionId) {
        PluginVersion v = version(versionId);
        try {
            return BarArchive.open(read(() -> store.bar(v.getId())));
        } catch (InvalidBarException e) {
            throw new IllegalStateException("stored plugin archive " + versionId + " no longer validates", e);
        }
    }

    private static Summary summary(Plugin p, PluginVersion v) {
        Listing l = listing(v);
        return new Summary(p.getId(), v.getName(), v.getYankedAt() == null ? v.getVersion() : null, v.getDescription(),
                author(p.getOwner()), p.isOfficial(), p.getDownloads(), l.platforms(),
                l.tools().stream().map(BarValidator.Tool::access).distinct().sorted().toList(), v.getReviewedAt(),
                // The stamp changes with the version, so the icon itself can be cached for long.
                v.getIconType() == null ? null : "/api/public/plugins/" + p.getId() + "/icon?v=" + v.getId().toString().substring(0, 8));
    }

    private static Author author(User u) {
        String name = u.getDisplayName();
        return new Author(u.getId(), name == null || name.isBlank() ? "Unnamed researcher" : name);
    }

    private static Listing listing(PluginVersion v) {
        return JSON.readValue(v.getListingJson(), Listing.class);
    }

    private static boolean owns(Plugin p, User user) {
        return p.getOwner().getId().equals(user.getId());
    }

    static boolean reserved(String id) {
        return RESERVED.contains(id) || RESERVED_PREFIXES.stream().anyMatch(id::startsWith);
    }

    /** Free text that ends up in terminals and on pages: one line, capped, no control characters. Null when blank. */
    private static String note(String s) {
        if (s == null) return null;
        s = s.replaceAll("[\\p{Cc}\\p{Cf}]+", " ").strip();
        if (s.length() > 1000) s = s.substring(0, s.offsetByCodePoints(0, Math.min(1000, s.codePointCount(0, s.length()))));
        return s.isEmpty() ? null : s;
    }

    private interface Read {
        byte[] get() throws IOException;
    }

    private static byte[] read(Read r) {
        try {
            return r.get();
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The file couldn't be read. Try again in a moment.", e);
        }
    }

    private static String sha256(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static ResponseStatusException bad(String why) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, why);
    }

    private static ResponseStatusException notFound(String why) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, why);
    }
}
