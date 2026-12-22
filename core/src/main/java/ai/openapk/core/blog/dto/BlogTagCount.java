package ai.openapk.core.blog.dto;

/** A tag and how many published posts carry it. */
public record BlogTagCount(String tag, long posts) {}
