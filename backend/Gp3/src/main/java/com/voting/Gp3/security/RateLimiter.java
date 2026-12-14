package com.voting.Gp3.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

@Service
public class RateLimiter {
    private final Map<String, Window> windows = new HashMap<>();
    private final int maxKeys;
    private final Clock clock;

    @Autowired
    public RateLimiter(SecurityRateLimits settings) {
        this(settings.maxKeys(), Clock.systemUTC());
    }

    RateLimiter(int maxKeys, Clock clock) {
        this.maxKeys = maxKeys;
        this.clock = clock;
    }

    public synchronized void enforce(String scope, String identifier, int limit, Duration period) {
        String key = key(scope, identifier);
        long now = clock.millis();
        Window window = windows.get(key);
        if (window == null) {
            if (windows.size() >= maxKeys) throw new LimitExceeded(60);
            window = new Window(now + period.toMillis());
            windows.put(key, window);
        } else if (now >= window.expiresAt) {
            window = new Window(now + period.toMillis());
            windows.put(key, window);
        }
        if (window.requests >= limit) {
            throw new LimitExceeded(Math.max(1, (window.expiresAt - now + 999) / 1000));
        }
        window.requests++;
    }

    public synchronized void reset(String scope, String identifier) {
        windows.remove(key(scope, identifier));
    }

    @Scheduled(fixedDelay = 60_000)
    public synchronized void removeExpiredWindows() {
        long now = clock.millis();
        windows.values().removeIf(window -> now >= window.expiresAt);
    }

    private String key(String scope, String identifier) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(identifier.getBytes(StandardCharsets.UTF_8));
            return scope + ":" + HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }

    private static final class Window {
        private final long expiresAt;
        private int requests;

        private Window(long expiresAt) {
            this.expiresAt = expiresAt;
        }
    }

    public static final class LimitExceeded extends RuntimeException {
        private final long retryAfterSeconds;

        public LimitExceeded(long retryAfterSeconds) {
            super("Too many attempts. Try again in " + retryAfterSeconds + " seconds.");
            this.retryAfterSeconds = retryAfterSeconds;
        }

        public long retryAfterSeconds() {
            return retryAfterSeconds;
        }
    }
}
