package com.voting.Gp3.security;

import java.util.Map;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class RateLimitExceptionHandler {
    @ExceptionHandler(RateLimiter.LimitExceeded.class)
    public ResponseEntity<?> rateLimited(RateLimiter.LimitExceeded exception) {
        return ResponseEntity.status(429)
                .header(HttpHeaders.RETRY_AFTER, Long.toString(exception.retryAfterSeconds()))
                .body(Map.of("message", exception.getMessage(), "retryAfter", exception.retryAfterSeconds()));
    }
}
