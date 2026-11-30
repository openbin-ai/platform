package ai.openapk.core.reports;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;
import java.util.function.LongSupplier;

/**
 * Brake on the anonymous abuse-report endpoint. Every accepted flag sends an
 * email to the operator, and the endpoint needs no account, so without a
 * limit it is a free way to flood that inbox and burn SES reputation.
 *
 * <p>Three sliding windows, all of which must have room: per report (one
 * post does not need flagging dozens of times), per client address, and a
 * global ceiling that holds even when the caller rotates addresses and
 * reports. In-memory, so per node and reset on restart: a brake, not an
 * audit trail.
 */
@Component
public class AbuseReportThrottle {

    static final int PER_REPORT = 3;
    static final Duration PER_REPORT_WINDOW = Duration.ofHours(24);
    static final int PER_CLIENT = 5;
    static final Duration PER_CLIENT_WINDOW = Duration.ofHours(1);
    static final int GLOBAL = 30;
    static final Duration GLOBAL_WINDOW = Duration.ofHours(1);

    /** Bound on tracked keys so a caller cycling addresses cannot grow the maps without limit. */
    private static final int MAX_KEYS = 10_000;

    private final LongSupplier clock;
    private final Map<UUID, Deque<Long>> byReport = new HashMap<>();
    private final Map<String, Deque<Long>> byClient = new HashMap<>();
    private final Deque<Long> global = new ArrayDeque<>();

    public AbuseReportThrottle() {
        this(System::currentTimeMillis);
    }

    AbuseReportThrottle(LongSupplier clock) {
        this.clock = clock;
    }

    /** True when this flag may go out; counts it against all three windows when it may. */
    public synchronized boolean tryAcquire(UUID reportId, String clientKey) {
        long now = clock.getAsLong();
        String client = clientKey == null || clientKey.isBlank() ? "unknown" : clientKey;

        if (byReport.size() > MAX_KEYS) sweep(byReport, now - PER_REPORT_WINDOW.toMillis());
        if (byClient.size() > MAX_KEYS) sweep(byClient, now - PER_CLIENT_WINDOW.toMillis());

        Deque<Long> report = byReport.computeIfAbsent(reportId, k -> new ArrayDeque<>());
        Deque<Long> perClient = byClient.computeIfAbsent(client, k -> new ArrayDeque<>());
        expire(report, now - PER_REPORT_WINDOW.toMillis());
        expire(perClient, now - PER_CLIENT_WINDOW.toMillis());
        expire(global, now - GLOBAL_WINDOW.toMillis());

        if (report.size() >= PER_REPORT || perClient.size() >= PER_CLIENT || global.size() >= GLOBAL) {
            return false;
        }
        report.addLast(now);
        perClient.addLast(now);
        global.addLast(now);
        return true;
    }

    private static void expire(Deque<Long> log, long cutoff) {
        while (!log.isEmpty() && log.peekFirst() <= cutoff) log.pollFirst();
    }

    private static <K> void sweep(Map<K, Deque<Long>> map, long cutoff) {
        for (Iterator<Deque<Long>> it = map.values().iterator(); it.hasNext(); ) {
            Deque<Long> log = it.next();
            expire(log, cutoff);
            if (log.isEmpty()) it.remove();
        }
        // Still full of live entries: someone is cycling keys inside the
        // window. Dropping the lot only forgets per-key history; the global
        // window is separate and still caps what gets sent.
        if (map.size() > MAX_KEYS) map.clear();
    }
}
