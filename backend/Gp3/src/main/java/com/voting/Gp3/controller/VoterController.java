package com.voting.Gp3.controller;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.voting.Gp3.Voter;
import com.voting.Gp3.repository.VoterRepository;
import com.voting.Gp3.security.RateLimiter;
import com.voting.Gp3.security.SecurityRateLimits;
import com.voting.Gp3.service.TelegramOtpService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

@RestController
@RequestMapping("/api/voters")
public class VoterController {

    private static final int STUDENT_SESSION_TIMEOUT_SECONDS = 6 * 60 * 60;
    private static final String PENDING_OTP = "pendingStudentOtp";
    private static final String OTP_VERIFY_RATE_LIMIT = "otp-telegram-account";

    private final VoterRepository voterRepository;
    private final PasswordEncoder passwordEncoder;
    private final SecureRandom secureRandom = new SecureRandom();
    private final TelegramOtpService telegramOtpService;
    private final RateLimiter limiter;
    private final SecurityRateLimits limits;

    public VoterController(VoterRepository voterRepository, PasswordEncoder passwordEncoder,
            TelegramOtpService telegramOtpService, RateLimiter limiter, SecurityRateLimits limits) {
        this.voterRepository = voterRepository;
        this.passwordEncoder = passwordEncoder;
        this.telegramOtpService = telegramOtpService;
        this.limiter = limiter;
        this.limits = limits;
    }

    @PostMapping("/request-otp")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ResponseEntity<?> requestOtp(HttpSession session) {
        if (!telegramOtpService.isConfigured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("message", "Telegram OTP delivery is not configured."));
        }

        String linkToken = (String) session.getAttribute("telegramLinkToken");
        String accountId = linkToken == null ? null : telegramOtpService.getLinkedChat(linkToken);
        if (accountId == null) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Connect your Telegram account before requesting an OTP."));
        }

        voterRepository.createTelegramVoterIfAbsent(accountId);
        Voter voter = voterRepository.findByTelegramAccountIdForUpdate(accountId).orElseThrow();
        Instant now = Instant.now();
        if (voter.getOtpRequestedAt() != null && now.isBefore(voter.getOtpRequestedAt().plusSeconds(60))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", Long.toString(Duration.between(now, voter.getOtpRequestedAt().plusSeconds(60)).toSeconds() + 1))
                    .body(Map.of("message", "Please wait one minute before requesting another OTP."));
        }

        limiter.enforce("otp-chat", accountId, limits.otpChatPer5Minutes(), Duration.ofMinutes(5));
        String otp = String.format("%06d", secureRandom.nextInt(1_000_000));
        String otpHash = passwordEncoder.encode(otp);
        try {
            telegramOtpService.sendOtp(accountId, otp);
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("message", "Telegram OTP delivery failed."));
        }

        Instant deliveredAt = Instant.now();
        voter.setOtpHash(otpHash);
        voter.setOtpExpiresAt(deliveredAt.plusSeconds(300));
        voter.setOtpRequestedAt(deliveredAt);
        afterCommit(() -> session.setAttribute(PENDING_OTP, new PendingOtp(accountId, otpHash)));
        return ResponseEntity.ok(Map.of("message", "OTP sent successfully to your Telegram account."));
    }

    @PostMapping("/verify-otp")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ResponseEntity<?> verifyOtp(@RequestBody VerifyOtp request, HttpServletRequest httpRequest, HttpSession session) {
        if (request.otp() == null || !request.otp().matches("\\d{6}")) {
            return ResponseEntity.badRequest().body(Map.of("message", "Enter the six-digit code from Telegram."));
        }

        if (!(session.getAttribute(PENDING_OTP) instanceof PendingOtp pending)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Connect Telegram and request a verification code first."));
        }

        String accountId = pending.accountId();
        limiter.enforce(OTP_VERIFY_RATE_LIMIT, accountId, limits.otpAccountPer5Minutes(), Duration.ofMinutes(5));
        Voter voter = voterRepository.findByTelegramAccountIdForUpdate(accountId).orElse(null);
        if (voter == null || !pending.otpHash().equals(voter.getOtpHash()) || voter.getOtpExpiresAt() == null
                || !voter.getOtpExpiresAt().isAfter(Instant.now())
                || !passwordEncoder.matches(request.otp(), voter.getOtpHash())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid or expired OTP."));
        }

        voter.setVerified(true);
        voter.setOtpHash(null);
        voter.setOtpExpiresAt(null);
        afterCommit(() -> {
            limiter.reset(OTP_VERIFY_RATE_LIMIT, accountId);
            httpRequest.changeSessionId();
            if (!httpRequest.isUserInRole("ADMIN")) {
                session.setMaxInactiveInterval(STUDENT_SESSION_TIMEOUT_SECONDS);
            }
            session.setAttribute("verifiedStudentId", voter.getId());
            session.removeAttribute(PENDING_OTP);
            session.removeAttribute("telegramLinkToken");
        });

        return ResponseEntity.ok(Map.of("message", "Student verified", "voterId", voter.getId()));
    }

    private void afterCommit(Runnable action) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }

    @GetMapping("/me")
    public ResponseEntity<?> getSessionVoter(HttpSession session) {
        Object studentId = session.getAttribute("verifiedStudentId");
        if (studentId == null) {
            return ResponseEntity.ok(Map.of("authenticated", false));
        }
        Voter voter = voterRepository.findById((Long) studentId).orElse(null);
        if (voter == null || !voter.isVerified()) {
            session.removeAttribute("verifiedStudentId");
            return ResponseEntity.ok(Map.of("authenticated", false));
        }
        return ResponseEntity.ok(Map.of(
            "authenticated", true,
            "id", voter.getId(),
            "hasVoted", voter.isHasVoted(),
            "votedTitles", voter.getVotedTitles(),
            "verified", voter.isVerified()
        ));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(HttpSession session) {
        session.invalidate();
        return ResponseEntity.ok(Map.of("message", "Logged out successfully"));
    }

    public record VerifyOtp(String otp) {}
    private record PendingOtp(String accountId, String otpHash) {}
}
