package com.voting.Gp3.controller;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.voting.Gp3.entity.TeacherVoteToken;
import com.voting.Gp3.service.TeacherVoteTokenService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

@RestController
@RequestMapping("/api/teacher")
public class TeacherTokenController {

    private final TeacherVoteTokenService teacherVoteTokenService;

    public TeacherTokenController(TeacherVoteTokenService teacherVoteTokenService) {
        this.teacherVoteTokenService = teacherVoteTokenService;
    }

    @PostMapping("/token")
    public ResponseEntity<?> generateToken() {
        TeacherVoteToken tokenRecord = teacherVoteTokenService.createToken("teacher");

        return ResponseEntity.ok(tokenPayload(tokenRecord));
    }

    @PostMapping("/tokens/batch")
    public ResponseEntity<?> generateTokens(@RequestBody Map<String, Object> payload) {
        Object requestedCount = payload == null ? null : payload.get("count");
        if (!(requestedCount instanceof Integer count) || count < 1 || count > 100) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Choose a whole number of tokens from 1 to 100."));
        }
        List<Map<String, Object>> tokens = teacherVoteTokenService.createTokens(count).stream()
                .map(this::tokenPayload)
                .toList();
        return ResponseEntity.status(HttpStatus.CREATED).body(tokens);
    }

    private Map<String, Object> tokenPayload(TeacherVoteToken tokenRecord) {
        return Map.of(
                "id", tokenRecord.getId(),
                "token", tokenRecord.getToken(),
                "expiresAt", tokenRecord.getExpiresAt().toString(),
                "createdAt", tokenRecord.getCreatedAt().toString(),
                "active", tokenRecord.isActive(),
                "used", tokenRecord.isUsed()
        );
    }

    @PostMapping("/verify")
    public ResponseEntity<?> verifyToken(@RequestBody Map<String, String> payload, HttpServletRequest request, HttpSession session) {
        String token = payload == null ? null : payload.get("token");
        TeacherVoteToken record = teacherVoteTokenService.findValidToken(token).orElse(null);

        if (record == null) {
            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Invalid or expired teacher token"));
        }

        request.changeSessionId();
        session.setAttribute("verifiedTeacherToken", token);

        return ResponseEntity.ok(Map.of(
                "message", "Teacher voting session started",
                "token", token,
                "expiresAt", record.getExpiresAt().toString(),
                "votedTitles", teacherVoteTokenService.getVotedTitles(record)
        ));
    }

    @GetMapping("/status")
    public ResponseEntity<?> getStatus(HttpSession session) {
        String token = (String) session.getAttribute("verifiedTeacherToken");
        TeacherVoteToken record = teacherVoteTokenService.findValidToken(token).orElse(null);

        if (record == null) {
            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Teacher token missing or expired"));
        }

        return ResponseEntity.ok(Map.of(
                "token", token,
                "expiresAt", record.getExpiresAt().toString(),
                "votedTitles", teacherVoteTokenService.getVotedTitles(record)
        ));
    }

    @GetMapping("/tokens")
    public ResponseEntity<List<Map<String, Object>>> listTokens() {
        List<Map<String, Object>> payload = new java.util.ArrayList<>();

        Instant now = Instant.now();
        for (TeacherVoteToken token : teacherVoteTokenService.findAll()) {
            Set<String> votedTitles = teacherVoteTokenService.getVotedTitles(token);
            Map<String, Object> item = new HashMap<>();
            item.put("id", token.getId());
            item.put("token", token.getToken());
            item.put("createdAt", token.getCreatedAt().toString());
            item.put("expiresAt", token.getExpiresAt().toString());
            item.put("active", token.isActive());
            item.put("used", token.isUsed() || !votedTitles.isEmpty());
            item.put("teacherName", token.getTeacherName());
            boolean valid = token.isActive() && token.getExpiresAt().isAfter(now);
            item.put("votedTitles", valid ? votedTitles : Set.of());
            payload.add(item);
        }

        return ResponseEntity.ok(payload);
    }

    @DeleteMapping("/tokens/{id}")
    public ResponseEntity<?> deleteToken(@PathVariable Long id) {
        teacherVoteTokenService.deleteToken(id);
        return ResponseEntity.noContent().build();
    }
}
