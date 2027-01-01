package ai.openapk.core.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.http.converter.autoconfigure.HttpMessageConvertersAutoConfiguration;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.tomcat.autoconfigure.servlet.TomcatServletWebServerAutoConfiguration;
import org.springframework.boot.webmvc.autoconfigure.DispatcherServletAutoConfiguration;
import org.springframework.boot.webmvc.autoconfigure.WebMvcAutoConfiguration;
import org.springframework.boot.webmvc.autoconfigure.error.ErrorMvcAutoConfiguration;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Runs a real server with the shipped application.yml, so a renamed Spring property fails here. */
@SpringBootTest(classes = ApiErrorAttributesTest.App.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ApiErrorAttributesTest {

    @LocalServerPort
    int port;

    @Test
    void reasonReachesTheClient() throws Exception {
        var resp = get("/reason");
        assertEquals(502, resp.statusCode());
        assertTrue(resp.body().contains("Upstream LLM call failed: 401"), resp.body());
    }

    @Test
    void unexpectedExceptionTextDoesNot() throws Exception {
        var resp = get("/crash");
        assertEquals(500, resp.statusCode());
        assertFalse(resp.body().contains("secret_table"), resp.body());
        assertFalse(resp.body().contains("trace"), resp.body());
    }

    private HttpResponse<String> get(String path) throws Exception {
        return HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Accept", "application/json").build(),
                HttpResponse.BodyHandlers.ofString());
    }

    @Configuration
    @Import({ApiErrorAttributes.class, Routes.class})
    @ImportAutoConfiguration({TomcatServletWebServerAutoConfiguration.class, DispatcherServletAutoConfiguration.class,
            WebMvcAutoConfiguration.class, ErrorMvcAutoConfiguration.class, JacksonAutoConfiguration.class,
            HttpMessageConvertersAutoConfiguration.class})
    static class App {}

    @RestController
    static class Routes {
        @GetMapping("/reason")
        String reason() {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Upstream LLM call failed: 401");
        }

        @GetMapping("/crash")
        String crash() {
            throw new IllegalStateException("could not execute: select * from secret_table");
        }
    }
}
