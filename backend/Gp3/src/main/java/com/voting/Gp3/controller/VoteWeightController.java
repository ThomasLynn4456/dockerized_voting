package com.voting.Gp3.controller;

import java.time.Duration;
import java.util.Locale;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.voting.Gp3.Admin;
import com.voting.Gp3.repository.AdminRepository;
import com.voting.Gp3.security.RateLimiter;
import com.voting.Gp3.security.SecurityRateLimits;
import com.voting.Gp3.service.ElectionSettingService;
import com.voting.Gp3.service.ElectionSettingService.VoteWeights;

@RestController
@RequestMapping("/api/titles/vote-weights")
public class VoteWeightController {
    private static final String CONFIRMATION_LIMIT = "vote-weight-account";

    private final ElectionSettingService settings;
    private final AdminRepository admins;
    private final PasswordEncoder encoder;
    private final RateLimiter limiter;
    private final SecurityRateLimits limits;

    public VoteWeightController(ElectionSettingService settings, AdminRepository admins,
            PasswordEncoder encoder, RateLimiter limiter, SecurityRateLimits limits) {
        this.settings = settings;
        this.admins = admins;
        this.encoder = encoder;
        this.limiter = limiter;
        this.limits = limits;
    }

    @GetMapping
    public ResponseEntity<VoteWeights> getWeights() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(settings.getVoteWeights());
    }

    @PutMapping
    public ResponseEntity<?> saveWeights(@RequestBody WeightChange change, Authentication authentication) {
        if (change.student() == null || change.student() < 0 || change.student() > 100) {
            return ResponseEntity.badRequest().body(Map.of("message", "Enter a student share from 0 to 100."));
        }
        if (change.username() == null || change.username().isBlank()
                || change.password() == null || change.password().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Enter your admin username and password."));
        }

        String email = authentication.getName();
        String account = email.toLowerCase(Locale.ROOT);
        limiter.enforce(CONFIRMATION_LIMIT, account, limits.loginAccountPer15Minutes(), Duration.ofMinutes(15));

        Admin admin = admins.findByEmailIgnoreCase(email).orElse(null);
        String username = change.username().strip();
        if (admin == null || !(username.equalsIgnoreCase(admin.getName()) || username.equalsIgnoreCase(admin.getEmail()))
                || !encoder.matches(change.password(), admin.getPassword())) {
            return ResponseEntity.status(401).body(Map.of("message", "The username or password did not match your admin account."));
        }

        VoteWeights saved = settings.updateVoteWeights(change.student());
        limiter.reset(CONFIRMATION_LIMIT, account);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(saved);
    }

    public record WeightChange(Integer student, String username, String password) {
        @Override
        public String toString() {
            return "WeightChange[student=" + student + "]";
        }
    }
}
