package ai.openapk.core.memorymap;

import ai.openapk.core.auth.CurrentUserService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;

@RestController
@RequestMapping("/api/projects/{projectId}/memory-map")
public class MemoryMapController {

    private final MemoryMapService service;
    private final CurrentUserService currentUser;

    public MemoryMapController(MemoryMapService service, CurrentUserService currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping
    public ResponseEntity<String> get(@PathVariable("projectId") UUID projectId) {
        return json(service.get(currentUser.current(), projectId));
    }

    /**
     * Takes the raw request instead of {@code @RequestBody}: Spring would
     * read and parse a body of any size before a validator could object, so
     * the size cap has to be applied while reading.
     */
    @PutMapping
    public ResponseEntity<String> put(@PathVariable("projectId") UUID projectId, HttpServletRequest request)
            throws IOException {
        var user = currentUser.current();
        return json(service.put(user, projectId, readCapped(request, MemoryMapService.MAX_BODY_BYTES)));
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable("projectId") UUID projectId) {
        service.delete(currentUser.current(), projectId);
    }

    /** Reads at most {@code max} bytes; 413 when the declared or actual body is larger. */
    static byte[] readCapped(HttpServletRequest request, int max) throws IOException {
        if (request.getContentLengthLong() > max) throw tooLarge(max);
        try (InputStream in = request.getInputStream()) {
            byte[] body = in.readNBytes(max + 1);
            if (body.length > max) throw tooLarge(max);
            return body;
        }
    }

    private static ResponseStatusException tooLarge(int max) {
        return new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE,
                "memory map is larger than " + (max / 1024 / 1024) + " MB");
    }

    private static ResponseEntity<String> json(String body) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(body);
    }
}
