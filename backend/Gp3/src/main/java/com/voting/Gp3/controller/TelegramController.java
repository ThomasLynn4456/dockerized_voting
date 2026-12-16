package com.voting.Gp3.controller;

import java.net.URI;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.voting.Gp3.service.TelegramOtpService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

@RestController
@RequestMapping("/api/telegram")
public class TelegramController {

    private static final String LINK_ERROR = "telegramLinkError";
    private final TelegramOtpService telegramOtpService;

    public TelegramController(TelegramOtpService telegramOtpService) {
        this.telegramOtpService = telegramOtpService;
    }

    @GetMapping("/link")
    public ResponseEntity<?> createLink(HttpSession session) {
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(Map.of("url", linkUrl(session)));
        } catch (IllegalStateException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    @GetMapping("/launch")
    public ResponseEntity<?> launchBot(HttpSession session) {
        try {
            String telegramUrl = linkUrl(session);
            return ResponseEntity.status(HttpStatus.FOUND)
                    .cacheControl(CacheControl.noStore())
                    .location(URI.create(telegramUrl))
                    .build();
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("message", ex.getMessage()));
        }
    }

    private String linkUrl(HttpSession session) {
        session.removeAttribute(LINK_ERROR);
        try {
            return telegramOtpService.createLinkUrl(sessionLinkToken(session));
        } catch (IllegalStateException ex) {
            session.setAttribute(LINK_ERROR, ex.getMessage());
            throw ex;
        }
    }

    private String sessionLinkToken(HttpSession session) {
        String token = (String) session.getAttribute("telegramLinkToken");
        if (!telegramOtpService.isLinkActive(token)) {
            token = telegramOtpService.createLinkToken();
            session.setAttribute("telegramLinkToken", token);
        }
        return token;
    }

    @GetMapping("/link/status")
    public ResponseEntity<?> linkStatus(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        String token = session == null ? null : (String) session.getAttribute("telegramLinkToken");
        String error = session == null ? null : (String) session.getAttribute(LINK_ERROR);
        String chatId = token == null ? null : telegramOtpService.getLinkedChat(token);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of(
                "available", telegramOtpService.isConfigured(),
                "active", telegramOtpService.isLinkActive(token),
                "linked", chatId != null,
                "error", error == null ? "" : error));
    }
}
