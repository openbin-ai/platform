package ai.openapk.core.contact;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import java.util.function.LongSupplier;

/**
 * Brake on the contact form. Every accepted message is an email to the
 * operator from a caller with no account, so without a limit it is a free
 * way to flood that inbox and burn SES reputation.
 *
 * <p>Two sliding windows, both of which must have room: per client address,
 * and a global ceiling that holds when the caller rotates addresses.
 * In-memory, so per node and reset on restart.
 */
@Component
public class ContactThrottle {

    static final int PER_CLIENT = 3;
    static final Duration PER_CLIENT_WINDOW = Duration.ofHours(1);
    static final int GLOBAL = 20;
    static final Duration GLOBAL_WINDOW = Duration.ofHours(1);

    /** Bound on tracked addresses so a caller cycling them cannot grow the map without limit. */
    private static final int MAX_KEYS = 10_000;

    private final LongSupplier clock;
    private final Map<String, Deque<Long>> byClient = new HashMap<>();
    private final Deque<Long> global = new ArrayDeque<>();

    public ContactThrottle() {
        this(System::currentTimeMillis);
    }

    ContactThrottle(LongSupplier clock) {
        this.clock = clock;
    }

    /** True when this message may go out; counts it against both windows when it may. */
    public synchronized boolean tryAcquire(String clientKey) {
        long now = clock.getAsLong();
        String client = clientKey == null || clientKey.isBlank() ? "unknown" : clientKey;

        // Forgetting per-address history is safe: the global window is
        // separate and still caps what gets sent.
        if (byClient.size() > MAX_KEYS) byClient.clear();

        Deque<Long> perClient = byClient.computeIfAbsent(client, k -> new ArrayDeque<>());
        expire(perClient, now - PER_CLIENT_WINDOW.toMillis());
        expire(global, now - GLOBAL_WINDOW.toMillis());

        if (perClient.size() >= PER_CLIENT || global.size() >= GLOBAL) return false;
        perClient.addLast(now);
        global.addLast(now);
        return true;
    }

    private static void expire(Deque<Long> log, long cutoff) {
        while (!log.isEmpty() && log.peekFirst() <= cutoff) log.pollFirst();
    }
}
