package com.voting.Gp3.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

class RateLimiterTest {
    private final MutableClock clock = new MutableClock();
    private final RateLimiter limiter = new RateLimiter(100, clock);

    @Test
    void expiresAtBoundaryAndRoundsRetryAfterUp() {
        limiter.enforce("login", "client", 1, Duration.ofSeconds(60));
        clock.now = clock.now.plusMillis(1001);
        try {
            limiter.enforce("login", "client", 1, Duration.ofSeconds(60));
            throw new AssertionError("Expected rate limit");
        } catch (RateLimiter.LimitExceeded ex) {
            assertThat(ex.retryAfterSeconds()).isEqualTo(59);
        }
        clock.now = Instant.EPOCH.plusSeconds(60);
        limiter.enforce("login", "client", 1, Duration.ofSeconds(60));
    }

    @Test
    void separatesClientsAndScopesAndAllowsReset() {
        limiter.enforce("login", "first", 1, Duration.ofMinutes(1));
        limiter.enforce("login", "second", 1, Duration.ofMinutes(1));
        limiter.enforce("otp", "first", 1, Duration.ofMinutes(1));
        assertThatThrownBy(() -> limiter.enforce("login", "first", 1, Duration.ofMinutes(1)))
                .isInstanceOf(RateLimiter.LimitExceeded.class);
        limiter.reset("login", "first");
        limiter.enforce("login", "first", 1, Duration.ofMinutes(1));
    }

    @Test
    void boundsMemoryAndReclaimsExpiredEntries() {
        RateLimiter small = new RateLimiter(1, clock);
        small.enforce("login", "first", 1, Duration.ofSeconds(1));
        assertThatThrownBy(() -> small.enforce("login", "second", 1, Duration.ofSeconds(1)))
                .isInstanceOf(RateLimiter.LimitExceeded.class);
        clock.now = clock.now.plusSeconds(1);
        small.removeExpiredWindows();
        small.enforce("login", "second", 1, Duration.ofSeconds(1));
    }

    @Test
    void concurrentRequestsCannotExceedTheLimit() throws Exception {
        var start = new CountDownLatch(1);
        var done = new CountDownLatch(30);
        var allowed = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(10)) {
            for (int i = 0; i < 30; i++) {
                executor.submit(() -> {
                    try {
                        start.await();
                        limiter.enforce("otp", "same-phone", 5, Duration.ofMinutes(5));
                        allowed.incrementAndGet();
                    } catch (RateLimiter.LimitExceeded ignored) {
                    } catch (InterruptedException ex) {
                        Thread.currentThread().interrupt();
                    } finally {
                        done.countDown();
                    }
                });
            }
            start.countDown();
            assertThat(done.await(5, TimeUnit.SECONDS)).isTrue();
            assertThat(allowed.get()).isEqualTo(5);
        }
    }

    private static class MutableClock extends Clock {
        private Instant now = Instant.EPOCH;
        public ZoneId getZone() { return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone) { return this; }
        public Instant instant() { return now; }
    }
}
