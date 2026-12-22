-- Blog overhaul (Dec 2026): autosave and slug freezing.
--
-- V40 generated the slug when the draft was CREATED, despite the column
-- comment saying "at first publish". With autosave a draft now exists from the
-- first keystroke, so the slug would be frozen as "untitled-draft" or a
-- half-typed title. A post's slug now follows its title until the first
-- publish, then freezes forever (unpublish/republish keeps it).
--
-- Existing rows default to frozen: some are published with links in the wild,
-- and an unpublished one may have been published before.
ALTER TABLE blog_posts ADD COLUMN slug_frozen BOOLEAN NOT NULL DEFAULT TRUE;

-- Cover image: hero on the post, thumbnail on feed cards, og:image on link
-- previews. Always one of the post's OWN uploaded images
-- (/api/community/blog/images/{post id}/...), checked at the API boundary,
-- so it can never point off-site.
ALTER TABLE blog_posts ADD COLUMN cover_image_url TEXT;

-- Tags: lowercase slugs, at most 5 per post (normalized in BlogService). An
-- array column rather than a join table: the only queries are "posts with tag
-- X" (GIN, below) and "most used tags" (unnest), and a post's tags are always
-- read and written together.
ALTER TABLE blog_posts ADD COLUMN tags TEXT[] NOT NULL DEFAULT '{}';
CREATE INDEX idx_blog_posts_tags ON blog_posts USING GIN (tags)
    WHERE published_at IS NOT NULL;

-- Full-text search. Generated, so it can never drift from the row; title
-- outranks summary outranks body. Not mapped on the entity.
ALTER TABLE blog_posts ADD COLUMN search tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', body_md), 'C')
) STORED;
CREATE INDEX idx_blog_posts_search ON blog_posts USING GIN (search);
