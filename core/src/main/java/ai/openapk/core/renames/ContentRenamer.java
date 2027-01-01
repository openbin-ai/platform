package ai.openapk.core.renames;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Applies a project's APPLIED renames to decompiled source text. Build one per
 * operation (it holds the whole rename set) and reuse it across files.
 *
 * <p>A row tagged {@code file:<path>} applies in that file only and wins over a
 * project-wide row for the same name. That scoping is what makes renaming
 * usable on R8 output, where {@code a} names something different in every file.
 *
 * <p>Each identifier is looked up once, so {a→b, b→c} never turns a into c.
 * In Java/Kotlin sources, string and char literals are left alone: they are
 * evidence, not identifiers. {@code package}/{@code import} lines only take
 * project-wide renames, since a one-letter name there is usually a package.
 *
 * <p>Not AST-aware: within its scope a rename hits every identifier with that
 * name. KEEP IN SYNC with shared/api/sourceRenames.ts.
 */
public final class ContentRenamer {

    /** source_path prefix for a rename that applies in one file only. */
    public static final String FILE_TAG = "file:";

    private final Map<String, String> global = new LinkedHashMap<>();
    private final Map<String, Map<String, String>> byFile = new HashMap<>();
    /** Project-wide originals that aren't one identifier (e.g. "a.b.C"). */
    private final Map<Pattern, String> phrases = new LinkedHashMap<>();

    public ContentRenamer(List<ProjectRename> applied) {
        for (ProjectRename r : applied) {
            String src = r.getSourcePath();
            if ("variable".equals(r.getScope())) continue; // belongs to one BIN function
            if (src != null && src.startsWith(FILE_TAG)) {
                byFile.computeIfAbsent(src.substring(FILE_TAG.length()), k -> new HashMap<>())
                        .put(r.getOriginal(), r.getSuggested());
            } else if (r.getOriginal().chars().allMatch(c -> isPart((char) c))) {
                global.putIfAbsent(r.getOriginal(), r.getSuggested());
            } else {
                phrases.put(Pattern.compile("\\b" + Pattern.quote(r.getOriginal()) + "\\b"), r.getSuggested());
            }
        }
    }

    public boolean isEmpty() {
        return global.isEmpty() && byFile.isEmpty() && phrases.isEmpty();
    }

    /** What {@code raw} is displayed as in {@code path}. */
    public String display(String path, String raw) {
        String s = byFile.getOrDefault(path, Map.of()).get(raw);
        return s != null ? s : global.getOrDefault(raw, raw);
    }

    /** Original names that some file displays as {@code shown}, plus {@code shown} itself. */
    public java.util.Set<String> originalsFor(String shown) {
        var out = new java.util.LinkedHashSet<String>();
        out.add(shown);
        global.forEach((o, s) -> { if (s.equals(shown)) out.add(o); });
        byFile.values().forEach(m -> m.forEach((o, s) -> { if (s.equals(shown)) out.add(o); }));
        return out;
    }

    public String apply(String path, String text) {
        Map<String, String> local = byFile.getOrDefault(path, Map.of());
        String out = local.isEmpty() && global.isEmpty() ? text : substitute(path, text, local);
        for (var e : phrases.entrySet()) {
            out = e.getKey().matcher(out).replaceAll(Matcher.quoteReplacement(e.getValue()));
        }
        return out;
    }

    private String substitute(String path, String text, Map<String, String> local) {
        boolean code = path != null && (path.endsWith(".java") || path.endsWith(".kt"));
        StringBuilder out = new StringBuilder(text.length() + 64);
        int n = text.length();
        boolean lineStart = true;
        boolean header = false;
        for (int i = 0; i < n; ) {
            char c = text.charAt(i);
            if (lineStart) {
                header = code && (text.startsWith("package ", i) || text.startsWith("import ", i));
                lineStart = false;
            }
            if (c == '\n') {
                lineStart = true;
                out.append(c);
                i++;
            } else if (code && (c == '"' || c == '\'')) {
                int end = literalEnd(text, i, c);
                out.append(text, i, end);
                i = end;
            } else if (isPart(c)) {
                int end = i + 1;
                while (end < n && isPart(text.charAt(end))) end++;
                String word = text.substring(i, end);
                String to = header ? null : local.get(word);
                if (to == null) to = global.get(word);
                out.append(to == null ? word : to);
                i = end;
            } else {
                out.append(c);
                i++;
            }
        }
        return out.toString();
    }

    /** Index after the literal opening at {@code i}, or {@code i + 1} if it never closes (an apostrophe in a comment). */
    private static int literalEnd(String s, int i, char quote) {
        // The longest char literal is a unicode escape, 8 characters with quotes.
        int limit = quote == '\'' ? Math.min(s.length(), i + 8) : s.length();
        for (int j = i + 1; j < limit; j++) {
            char c = s.charAt(j);
            if (c == '\n') break;
            if (c == '\\') j++;
            else if (c == quote) return j + 1;
        }
        return i + 1;
    }

    private static boolean isPart(char c) {
        if (c < 128) return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '$';
        return Character.isLetterOrDigit(c) || Character.isSurrogate(c);
    }
}
