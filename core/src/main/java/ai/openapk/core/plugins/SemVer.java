package ai.openapk.core.plugins;

import java.math.BigInteger;
import java.util.regex.Pattern;

/** A plugin version: X.Y.Z with an optional -prerelease, ordered by semver precedence. */
public record SemVer(String text) implements Comparable<SemVer> {

    private static final String NUM = "(0|[1-9][0-9]{0,8})";
    private static final Pattern RELEASE = Pattern.compile(NUM + "\\." + NUM + "\\." + NUM);
    private static final String ID = "(0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)";
    private static final Pattern FULL =
            Pattern.compile(RELEASE.pattern() + "(-" + ID + "(\\." + ID + ")*)?");

    public static boolean valid(String s) {
        return s.length() <= 40 && FULL.matcher(s).matches();
    }

    /** X.Y.Z with nothing after it. */
    public static boolean validRelease(String s) {
        return s.length() <= 40 && RELEASE.matcher(s).matches();
    }

    @Override
    public int compareTo(SemVer o) {
        String[] a = text.split("-", 2), b = o.text.split("-", 2);
        int c = compareIds(a[0], b[0]);
        if (c != 0) return c;
        if (a.length != b.length) return b.length - a.length; // a prerelease comes before its release
        return a.length == 1 ? 0 : compareIds(a[1], b[1]);
    }

    private static int compareIds(String x, String y) {
        String[] a = x.split("\\."), b = y.split("\\.");
        for (int i = 0; i < Math.min(a.length, b.length); i++) {
            boolean an = digits(a[i]), bn = digits(b[i]);
            int c = an && bn ? new BigInteger(a[i]).compareTo(new BigInteger(b[i]))
                    : an != bn ? (an ? -1 : 1)
                    : a[i].compareTo(b[i]);
            if (c != 0) return c;
        }
        return a.length - b.length;
    }

    private static boolean digits(String s) {
        return s.chars().allMatch(c -> c >= '0' && c <= '9');
    }
}
