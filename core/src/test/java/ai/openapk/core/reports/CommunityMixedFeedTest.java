package ai.openapk.core.reports;

import ai.openapk.core.blog.dto.BlogPostSummary;
import ai.openapk.core.reports.dto.CommunityFeedItem;
import ai.openapk.core.reports.dto.CommunityReportSummary;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Merge order and source paging for the mixed reports + posts feed. */
class CommunityMixedFeedTest {

    private static CommunityFeedItem report(String title, int minutesAgo, long votes) {
        return CommunityFeedItem.of(new CommunityReportSummary(UUID.randomUUID(), UUID.randomUUID(), title, "p",
                null, List.of(), "x", Instant.now().minusSeconds(minutesAgo * 60L), UUID.randomUUID(),
                "a", "m", "", votes, false, List.of()));
    }

    private static CommunityFeedItem post(String title, int minutesAgo, long votes) {
        return CommunityFeedItem.of(new BlogPostSummary(UUID.randomUUID(), "s", title, "", UUID.randomUUID(),
                "a", "m", Instant.now().minusSeconds(minutesAgo * 60L), Instant.now(), votes, 0,
                false, false, false, 1, null, List.of(), false));
    }

    private static List<String> titles(List<CommunityFeedItem> items) {
        return items.stream().map(i -> i.report() != null ? i.report().title() : i.post().title()).toList();
    }

    @Test
    void newestInterleavesBothKinds() {
        var all = new ArrayList<>(List.of(report("r-old", 30, 9), post("p-new", 1, 0), report("r-mid", 10, 0), post("p-old", 60, 5)));
        all.sort(CommunityMixedFeedService.order(false));
        assertEquals(List.of("p-new", "r-mid", "r-old", "p-old"), titles(all));
    }

    @Test
    void trendingRanksByVotesThenRecency() {
        var all = new ArrayList<>(List.of(report("r9", 30, 9), post("p5-new", 1, 5), post("p5-old", 60, 5), report("r0", 1, 0)));
        all.sort(CommunityMixedFeedService.order(true));
        assertEquals(List.of("r9", "p5-new", "p5-old", "r0"), titles(all));
    }

    @Test
    void readsSourcePagesUntilItHasEnough() {
        List<Integer> asked = new ArrayList<>();
        // A source with 120 items served 50 per page.
        var got = CommunityMixedFeedService.top(70, pg -> {
            asked.add(pg);
            return IntStream.range(pg * 50, Math.min(120, pg * 50 + 50)).mapToObj(i -> post("p" + i, i, 0)).toList();
        });
        assertEquals(70, got.size());
        assertEquals(List.of(0, 1), asked);

        asked.clear();
        var dry = CommunityMixedFeedService.top(500, pg -> {
            asked.add(pg);
            return IntStream.range(pg * 50, Math.min(120, pg * 50 + 50)).mapToObj(i -> post("p" + i, i, 0)).toList();
        });
        assertEquals(120, dry.size());
        assertEquals(List.of(0, 1, 2), asked);
    }
}
