package com.voting.Gp3.controller;

import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.voting.Gp3.Admin;
import com.voting.Gp3.dto.LoginRequest;
import com.voting.Gp3.repository.AdminRepository;
import com.voting.Gp3.security.RateLimiter;
import com.voting.Gp3.security.SecurityRateLimits;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AdminRepository adminRepository;
    private final PasswordEncoder passwordEncoder;
    private final RateLimiter limiter;
    private final SecurityRateLimits limits;

    public AuthController(
            AdminRepository adminRepository,
            PasswordEncoder passwordEncoder,
            RateLimiter limiter,
            SecurityRateLimits limits) {

        this.adminRepository = adminRepository;
        this.passwordEncoder = passwordEncoder;
        this.limiter = limiter;
        this.limits = limits;
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request, HttpServletRequest httpRequest, HttpSession session) {
        if (request.getEmail() == null || request.getEmail().isBlank()) {
            return ResponseEntity.badRequest().body("Username is required");
        }

        if (request.getPassword() == null || request.getPassword().isBlank()) {
            return ResponseEntity.badRequest().body("Password is required");
        }

        String identifier = request.getEmail().trim();
        Optional<Admin> adminOptional = adminRepository.findByEmailIgnoreCase(identifier)
                .or(() -> adminRepository.findFirstByNameIgnoreCase(identifier));
        String accountKey = adminOptional.map(admin -> "id:" + admin.getId())
                .orElse("unknown:" + identifier.toLowerCase(Locale.ROOT));
        limiter.enforce("login-account", accountKey, limits.loginAccountPer15Minutes(), Duration.ofMinutes(15));
        if (adminOptional.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid username or password");
        }

        Admin admin = adminOptional.get();
        if (!passwordEncoder.matches(request.getPassword(), admin.getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid username or password");
        }

        limiter.reset("login-account", accountKey);
        httpRequest.changeSessionId();
        session.setMaxInactiveInterval(httpRequest.getServletContext().getSessionTimeout() * 60);
        UsernamePasswordAuthenticationToken authentication =
                UsernamePasswordAuthenticationToken.authenticated(
                        admin.getEmail(), null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContext securityContext = SecurityContextHolder.createEmptyContext();
        securityContext.setAuthentication(authentication);
        SecurityContextHolder.setContext(securityContext);
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, securityContext);

        return ResponseEntity.ok(Map.of(
            "message", "Login successful",
            "name", admin.getName(),
            "email", admin.getEmail()
        ));
    }

    @GetMapping("/csrf")
    public ResponseEntity<?> csrf(CsrfToken token) {
        return ResponseEntity.ok()
                .header("Cache-Control", "no-store")
                .body(Map.of("token", token.getToken(), "headerName", token.getHeaderName()));
    }

    @GetMapping("/session")
    public ResponseEntity<?> session(Authentication authentication) {
        if (authentication == null || authentication instanceof AnonymousAuthenticationToken || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Administrator login is required"));
        }
        return ResponseEntity.ok(Map.of("email", authentication.getName()));
    }
}
