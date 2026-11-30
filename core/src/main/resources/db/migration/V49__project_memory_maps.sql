-- User-defined memory regions for a BIN project: the peripherals, RAM and
-- ROM a firmware image talks to but does not contain (so the decompiler
-- shows bare addresses). Usually imported from a vendor SVD file.
--
-- One document per project, replaced whole on every save. It is a display
-- layer like renames: the analysis blob is never rewritten. The document is
-- validated and size-capped before it gets here (MemoryMapValidator), so
-- map_jsonb is bounded at a couple of MB worst case.
CREATE TABLE project_memory_maps (
    project_id     UUID PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    map_jsonb      JSONB NOT NULL,
    region_count   INT NOT NULL,
    register_count INT NOT NULL,
    updated_by     UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
