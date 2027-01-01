package ai.openapk.core.renames;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The same cases as shared/api/sourceRenames.test.ts: the two must agree. */
class ContentRenamerTest {

    @Test
    void aFileRenameStaysInItsFileAndBeatsAProjectWideOne() {
        var x = of(r("a", "everywhere", null), r("a", "UserManager", "file:p/X.java"));
        assertEquals("UserManager.b(UserManager);", x.apply("p/X.java", "a.b(a);"));
        assertEquals("everywhere.b(everywhere);", x.apply("p/Y.java", "a.b(a);"));
    }

    @Test
    void anUntaggedPathIsInformational() {
        assertEquals("Bar", of(r("Foo", "Bar", "p/X.java")).apply("p/Y.java", "Foo"));
    }

    @Test
    void literalsAreLeftAlone() {
        var x = of(r("a", "key", null));
        assertEquals("put(\"a\", 'a', key, \"\\\"a\"); // don't key",
                x.apply("X.java", "put(\"a\", 'a', a, \"\\\"a\"); // don't a"));
        assertEquals("<x n=\"key\"/>", x.apply("m.xml", "<x n=\"a\"/>"));
    }

    @Test
    void headerLinesOnlyTakeProjectWideRenames() {
        String src = "package a.b;\nimport a.C;\na x;";
        assertEquals("package a.b;\nimport a.C;\nz x;", of(r("a", "z", "file:X.java")).apply("X.java", src));
        assertEquals("package a.b;\nimport a.Login;\na x;", of(r("C", "Login", null)).apply("X.java", src));
    }

    @Test
    void chainsAndSwapsResolveInOnePass() {
        assertEquals("b a ab a$1", of(r("a", "b", null), r("b", "a", null)).apply("X.java", "a b ab a$1"));
        assertEquals("load()", of(r("$fn", "load", null)).apply("X.java", "$fn()"));
    }

    @Test
    void displayAndOriginalsForDriveUsageLookups() {
        var x = of(r("a", "Login", "file:X.java"));
        assertEquals("Login", x.display("X.java", "a"));
        assertEquals("a", x.display("Y.java", "a"));
        assertEquals(Set.of("Login", "a"), x.originalsFor("Login"));
        assertTrue(of().isEmpty());
    }

    private static ContentRenamer of(ProjectRename... rows) {
        return new ContentRenamer(List.of(rows));
    }

    private static ProjectRename r(String original, String suggested, String sourcePath) {
        ProjectRename r = new ProjectRename();
        r.setOriginal(original);
        r.setSuggested(suggested);
        r.setSourcePath(sourcePath);
        r.setScope("symbol");
        r.setStatus(RenameStatus.APPLIED);
        return r;
    }
}
