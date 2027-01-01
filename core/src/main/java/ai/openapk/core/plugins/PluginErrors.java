package ai.openapk.core.plugins;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

/**
 * Plugin endpoints always say why they refused: an author has to be able to
 * fix their archive, and `binny plugin` prints the message as it is.
 */
@RestControllerAdvice(basePackageClasses = PluginErrors.class)
class PluginErrors {

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, Object>> refused(ResponseStatusException e) {
        String message = e.getReason() == null ? "The request was refused." : e.getReason();
        return ResponseEntity.status(e.getStatusCode()).header("Cache-Control", "no-store")
                .body(Map.of("status", e.getStatusCode().value(), "message", message));
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    ResponseEntity<Map<String, Object>> noFile(MissingServletRequestPartException e) {
        return refused(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Send the .bar as the form field \"" + e.getRequestPartName() + "\"."));
    }
}
