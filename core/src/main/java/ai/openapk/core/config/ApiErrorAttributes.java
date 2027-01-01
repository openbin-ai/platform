package ai.openapk.core.config;

import org.springframework.boot.web.error.ErrorAttributeOptions;
import org.springframework.boot.webmvc.error.DefaultErrorAttributes;
import org.springframework.stereotype.Component;
import org.springframework.web.ErrorResponse;
import org.springframework.web.context.request.WebRequest;

import java.util.Map;

/**
 * Error bodies carry the reason we wrote for the user, but not the message of
 * an exception nobody handled: that can hold SQL, file paths or hostnames.
 */
@Component
public class ApiErrorAttributes extends DefaultErrorAttributes {

    @Override
    public Map<String, Object> getErrorAttributes(WebRequest request, ErrorAttributeOptions options) {
        Map<String, Object> body = super.getErrorAttributes(request, options);
        Throwable error = getError(request);
        if (error != null && !(error instanceof ErrorResponse) && Integer.valueOf(500).equals(body.get("status"))) {
            body.remove("message");
        }
        return body;
    }
}
