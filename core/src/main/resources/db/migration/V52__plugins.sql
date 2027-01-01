-- BINNY plugin marketplace. A plugin is a .bar archive (a zip holding an MCP
-- server, its manifest and optional skills) that analysts install with
-- `binny plugin install <id>`. It is code that runs on their machine, so a
-- version is only public after the operator has approved it.
--
-- The archive and icon live in object storage under plugins/<version uuid>/.
-- What the marketplace shows is copied out of the archive's manifest once, at
-- upload, by the validator that enforces BINNY's own rules (BarValidator).

CREATE TABLE plugins (
    id                 TEXT PRIMARY KEY,
    owner_id           UUID NOT NULL REFERENCES users(id),
    official           BOOLEAN NOT NULL DEFAULT FALSE,
    downloads          BIGINT NOT NULL DEFAULT 0,
    -- The highest approved, unyanked version: what the listing shows.
    -- Maintained by PluginService whenever a version changes state.
    current_version_id UUID,
    taken_down_at      TIMESTAMPTZ,
    takedown_reason    TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_plugins_owner ON plugins(owner_id);

CREATE TABLE plugin_versions (
    -- Also the storage key. A resubmitted version gets a new row, so an
    -- approval can never land on bytes the reviewer did not look at.
    id            UUID PRIMARY KEY,
    plugin_id     TEXT NOT NULL REFERENCES plugins(id) ON DELETE CASCADE,
    version       TEXT NOT NULL,
    status        TEXT NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    sha256        TEXT NOT NULL,
    size_bytes    BIGINT NOT NULL,
    name          TEXT NOT NULL,
    description   TEXT NOT NULL,
    -- Lower-cased id, name, description and keywords, for the search box.
    search_text   TEXT NOT NULL,
    listing_jsonb JSONB NOT NULL,
    readme        TEXT,
    icon_type     TEXT,
    submitted_by  UUID NOT NULL REFERENCES users(id),
    submitted_at  TIMESTAMPTZ NOT NULL,
    reviewed_by   UUID REFERENCES users(id),
    reviewed_at   TIMESTAMPTZ,
    review_note   TEXT,
    yanked_at     TIMESTAMPTZ,
    yank_reason   TEXT,
    UNIQUE (plugin_id, version)
);

ALTER TABLE plugins
    ADD CONSTRAINT fk_plugins_current_version
    FOREIGN KEY (current_version_id) REFERENCES plugin_versions(id) ON DELETE SET NULL;

CREATE INDEX idx_plugin_versions_pending ON plugin_versions(submitted_at) WHERE status = 'PENDING';
CREATE INDEX idx_plugin_versions_submitter ON plugin_versions(submitted_by);
