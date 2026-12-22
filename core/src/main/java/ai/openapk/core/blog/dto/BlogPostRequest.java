package ai.openapk.core.blog.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Create / update body. The client sends markdown text — typically the
 * contents of a .md or .txt file the author dropped into the editor, which is
 * the workflow people were faking with script uploads.
 */
public record BlogPostRequest(
        @NotBlank
        @Size(min = 1, max = 300)
        String title,

        @Size(max = 500)
        String summary,

        // 400k of markdown is a very long essay and still far under the 1MB
        // request cap. The bound exists so a runaway paste can't become a
        // multi-megabyte row that the feed then has to skip over.
        // May be blank while drafting (autosave and image paste create the
        // draft before anything is written); publish() enforces a body.
        @NotNull
        @Size(max = 400_000)
        String bodyMd,

        // Optional. Must be one of this post's own uploaded images; checked
        // in BlogService because the post id isn't known here.
        @Size(max = 300)
        String coverImageUrl,

        // Free-form from the client; normalized (and capped at 5) server-side.
        @Size(max = 20)
        java.util.List<@Size(max = 60) String> tags
) {}
