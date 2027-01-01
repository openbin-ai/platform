package ai.openapk.core.plugins.dto;

import ai.openapk.core.plugins.BarValidator.Agent;
import ai.openapk.core.plugins.BarValidator.Device;
import ai.openapk.core.plugins.BarValidator.Server;
import ai.openapk.core.plugins.BarValidator.Tool;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Marketplace wire types. `binny plugin` and both web apps read these. */
public final class PluginDtos {

    private PluginDtos() {}

    public record Author(UUID id, String displayName) {}

    /** {@code version} is null only when every approved version has been yanked. */
    public record Summary(String id, String name, String version, String description, Author author, boolean official,
                          long downloads, List<String> platforms, List<String> access, Instant updatedAt, String iconUrl) {}

    public record Page(List<Summary> items, int page, int size, long total) {}

    public record VersionInfo(String version, String sha256, long sizeBytes, String minBinny, Instant publishedAt,
                              boolean yanked, String yankReason) {}

    public record Detail(@JsonUnwrapped Summary summary, String homepage, String license, List<String> keywords,
                         List<String> permissions, List<String> requires, List<Device> devices, Server server,
                         List<Tool> tools, Agent agent, String readme, List<VersionInfo> versions) {}

    public record Submitted(String id, String version, String status, String sha256, String message) {}

    public record MyVersion(String version, String status, String reviewNote, Instant submittedAt, boolean yanked) {}

    public record MyPlugin(String id, String name, long downloads, boolean takenDown, List<MyVersion> versions) {}

    public record Yanked(String id, String version, boolean yanked) {}

    public record ReasonRequest(String reason) {}

    // ---- operator review (used by the private admin controller) ----

    public record PendingRow(UUID versionId, String id, String name, String version, String description, Author submittedBy,
                             Instant submittedAt, String sha256, long sizeBytes, boolean firstSubmission,
                             List<String> permissions, List<Tool> tools, Server server) {}

    public record ArchiveFile(String path, long size, boolean executable) {}

    public record ArchiveText(String path, String text) {}
}
