package com.voting.Gp3.config;

import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.security.config.Customizer;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.voting.Gp3.security.ApiRateLimitFilter;
import com.voting.Gp3.security.RateLimiter;
import com.voting.Gp3.security.SecurityRateLimits;

@Configuration
@EnableConfigurationProperties(SecurityRateLimits.class)
public class SecurityConfig {

    private final List<String> allowedOriginPatterns;

    public SecurityConfig(
            @Value("${app.cors.allowed-origin-patterns:http://localhost:3000,http://127.0.0.1:3000,http://192.168.*:3000,http://10.*:3000,http://172.*:3000}")
            List<String> allowedOriginPatterns) {
        this.allowedOriginPatterns = allowedOriginPatterns;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(allowedOriginPatterns);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, RateLimiter limiter, SecurityRateLimits limits) throws Exception {
        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(Customizer.withDefaults())
            .addFilterBefore(new ApiRateLimitFilter(limiter, limits), CsrfFilter.class)
            .exceptionHandling(errors -> errors.accessDeniedHandler((request, response, exception) -> {
                response.setStatus(403);
                response.setContentType("application/json");
                response.getWriter().write(exception instanceof CsrfException
                        ? "{\"code\":\"INVALID_CSRF_TOKEN\",\"message\":\"Refresh the security token and try again.\"}"
                        : "{\"message\":\"Administrator login is required.\"}");
            }))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers(HttpMethod.PUT, "/api/titles/appearance", "/api/titles/appearance/navbar",
                        "/api/titles/appearance/header", "/api/titles/appearance/home-decoration",
                        "/api/titles/vote-weights", "/api/titles/voting-time", "/api/titles/*/result-leader", "/api/welcome", "/api/home/gallery")
                .hasRole("ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/welcome", "/api/home/gallery", "/api/home/gallery/image/*").permitAll()
                .requestMatchers(
                    "/api/test",
                    "/api/auth/login",
                    "/api/auth/csrf",
                    "/api/voters/**",
                    "/api/telegram/**",
                    "/api/teacher/verify",
                    "/api/teacher/status",
                    "/api/titles/*/candidates/*/vote",
                    "/api/titles/teacher/**",
                    "/api/candidates_images/**",
                    "/candidates_images/**"
                ).permitAll()
                .requestMatchers(HttpMethod.GET, "/api/titles", "/api/titles/**", "/api/candidates", "/api/candidates/**")
                .permitAll()
                .anyRequest().authenticated()
            );

        return http.build();
    }
}
