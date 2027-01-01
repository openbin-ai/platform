package ai.openapk.core.renames.dto;

import jakarta.validation.constraints.AssertTrue;

import java.util.List;
import java.util.UUID;

/**
 * Body for POST /renames/apply — flips suggestions to APPLIED. Prefer
 * {@code ids}: {@code originals} hits every row with that name, in every
 * file, which is only safe where names are unique.
 */
public record ApplyRenamesRequest(List<String> originals, List<UUID> ids) {
    @AssertTrue(message = "originals or ids is required")
    public boolean isNotEmpty() {
        return (originals != null && !originals.isEmpty()) || (ids != null && !ids.isEmpty());
    }
}
