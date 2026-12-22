package ai.openapk.core.blog;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** Image type comes from magic bytes, never from the client's Content-Type. */
class BlogImageSniffTest {

    private static byte[] b(int... v) {
        byte[] out = new byte[v.length];
        for (int i = 0; i < v.length; i++) out[i] = (byte) v[i];
        return out;
    }

    @Test
    void recognisesTheFourAllowedFormats() {
        assertEquals("png", BlogImageService.sniff(b(0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0)));
        assertEquals("jpg", BlogImageService.sniff(b(0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0)));
        assertEquals("gif", BlogImageService.sniff("GIF89a......".getBytes(StandardCharsets.US_ASCII)));
        assertEquals("webp", BlogImageService.sniff("RIFF\0\0\0\0WEBP".getBytes(StandardCharsets.US_ASCII)));
    }

    @Test
    void refusesSvgHtmlAndShortInput() {
        assertNull(BlogImageService.sniff("<svg xmlns=".getBytes(StandardCharsets.US_ASCII)));
        assertNull(BlogImageService.sniff("<!doctype ht".getBytes(StandardCharsets.US_ASCII)));
        assertNull(BlogImageService.sniff("RIFF\0\0\0\0WAVE".getBytes(StandardCharsets.US_ASCII)));
        assertNull(BlogImageService.sniff(new byte[0]));
    }
}
