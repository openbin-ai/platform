package ai.openapk.core.plugins;

import ai.openapk.core.auth.CurrentUserService;
import ai.openapk.core.plugins.dto.PluginDtos.MyPlugin;
import ai.openapk.core.plugins.dto.PluginDtos.ReasonRequest;
import ai.openapk.core.plugins.dto.PluginDtos.Submitted;
import ai.openapk.core.plugins.dto.PluginDtos.Yanked;
import ai.openapk.core.reports.CommunityController;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/** What a signed-in publisher can do: submit a version, follow its review, withdraw it. */
@RestController
@RequestMapping("/api/plugins")
public class PluginController {

    private final PluginService service;
    private final CurrentUserService currentUser;
    private final boolean selfHosted;

    public PluginController(PluginService service, CurrentUserService currentUser,
                            @Value("${openapk.web.self-hosted:false}") boolean selfHosted) {
        this.service = service;
        this.currentUser = currentUser;
        this.selfHosted = selfHosted;
    }

    @PostMapping(consumes = "multipart/form-data")
    @ResponseStatus(HttpStatus.CREATED)
    public Submitted submit(@RequestParam("file") MultipartFile file, @AuthenticationPrincipal Jwt jwt) {
        if (!CommunityController.emailVerifiedEnough(jwt, selfHosted)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Verify your email address before publishing a plugin.");
        }
        return service.submit(currentUser.current(), file);
    }

    @GetMapping("/mine")
    public List<MyPlugin> mine() {
        return service.mine(currentUser.current());
    }

    @PostMapping("/{id}/versions/{version}/yank")
    public Yanked yank(@PathVariable String id, @PathVariable String version, @RequestBody(required = false) ReasonRequest req) {
        return service.yank(currentUser.current(), id, version, req == null ? null : req.reason());
    }
}
