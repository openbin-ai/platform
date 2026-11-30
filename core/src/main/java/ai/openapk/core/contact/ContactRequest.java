package ai.openapk.core.contact;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * The landing contact form. Sizes are capped so the SES body is bounded.
 * {@code website} is a honeypot: the form hides it from people, so anything
 * in it came from a bot filling every field.
 */
public record ContactRequest(
        @NotBlank @Size(max = 120, message = "name too long") String name,
        @NotBlank @Email @Size(max = 200, message = "email too long") String email,
        @Size(max = 40) String topic,
        @NotBlank @Size(min = 10, max = 5000, message = "message must be 10 to 5000 characters") String message,
        @Size(max = 200) String website
) {}
