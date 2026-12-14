package com.voting.Gp3.security;

import java.io.IOException;
import java.time.Duration;

import org.springframework.http.HttpHeaders;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

public class ApiRateLimitFilter extends OncePerRequestFilter {
    private final RateLimiter limiter;
    private final SecurityRateLimits limits;

    public ApiRateLimitFilter(RateLimiter limiter, SecurityRateLimits limits) {
        this.limiter = limiter;
        this.limits = limits;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return request.getMethod().equals("OPTIONS")
                || !request.getRequestURI().startsWith(request.getContextPath() + "/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        String client = request.getRemoteAddr();
        try {
            limiter.enforce("api-ip", client, limits.apiPerMinute(), Duration.ofMinutes(1));
            if (request.getMethod().equals("POST")) {
                switch (path) {
                    case "/api/auth/login" ->
                        limiter.enforce("login-ip", client, limits.loginPerMinute(), Duration.ofMinutes(1));
                    case "/api/voters/request-otp" ->
                        limiter.enforce("otp-request-ip", client, limits.otpRequestPerMinute(), Duration.ofMinutes(1));
                    case "/api/voters/verify-otp" ->
                        limiter.enforce("otp-verify-ip", client, limits.otpVerifyPerMinute(), Duration.ofMinutes(1));
                    case "/api/teacher/verify" ->
                        limiter.enforce("teacher-verify-ip", client, limits.teacherVerifyPerMinute(), Duration.ofMinutes(1));
                    default -> { }
                }
            }
            if (path.equals("/api/telegram/link") || path.equals("/api/telegram/launch")) {
                limiter.enforce("telegram-link-ip", client, limits.telegramLinkPerMinute(), Duration.ofMinutes(1));
            }
        } catch (RateLimiter.LimitExceeded ex) {
            response.setStatus(429);
            response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(ex.retryAfterSeconds()));
            response.setContentType("application/json");
            response.getWriter().write("{\"message\":\"" + ex.getMessage()
                    + "\",\"retryAfter\":" + ex.retryAfterSeconds() + "}");
            return;
        }
        chain.doFilter(request, response);
    }
}
