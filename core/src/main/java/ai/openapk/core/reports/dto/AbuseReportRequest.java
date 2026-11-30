package ai.openapk.core.reports.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * "Report abuse" payload. Reason text is capped so the SES email body is
 * bounded. {@code reporterEmail} is IGNORED: flagging now requires an
 * account and the reporter is taken from the token. The field stays so web
 * clients built before that change, which still send it, don't 400.
 */
public record AbuseReportRequest(
        @NotBlank @Size(max = 2000, message = "reason too long") String reason,
        @Email @Size(max = 200, message = "email too long") String reporterEmail
) {}
