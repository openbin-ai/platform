package ai.openapk.core.blog;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** Tags are slugs so /blog?tag=x is stable whatever the author typed. */
class BlogTagTest {

    @Test
    void normalizesWhatPeopleType() {
        assertEquals("malware-analysis", BlogService.normalizeTag("#Malware Analysis"));
        assertEquals("c++", BlogService.normalizeTag("C++"));
        assertEquals("c#", BlogService.normalizeTag("C#"));
        assertEquals("arm64", BlogService.normalizeTag(" ARM64 "));
        assertEquals("reverse-engineering", BlogService.normalizeTag("reverse__engineering"));
        assertEquals("analisis", BlogService.normalizeTag("Análisis"));
        assertEquals("x", BlogService.normalizeTag("--x--"));
    }

    @Test
    void rejectsEmptyAndHostileInput() {
        assertNull(BlogService.normalizeTag(null));
        assertNull(BlogService.normalizeTag("   "));
        assertNull(BlogService.normalizeTag("###"));
        assertEquals("scriptalert1script", BlogService.normalizeTag("<script>alert(1)</script>"));
    }

    @Test
    void capsAtFiveAndDedupes() {
        List<String> out = BlogService.normalizeTags(Arrays.asList("ELF", "elf", "#elf", null, "a", "b", "c", "d", "e"));
        assertEquals(List.of("elf", "a", "b", "c", "d"), out);
        assertEquals(List.of(), BlogService.normalizeTags(null));
    }
}
