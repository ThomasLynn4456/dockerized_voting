package com.voting.Gp3.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.voting.Gp3.entity.TeacherVoteToken;
import com.voting.Gp3.repository.TeacherVoteTokenRepository;

@Service
public class TeacherVoteTokenService {

    private final TeacherVoteTokenRepository teacherVoteTokenRepository;

    public TeacherVoteTokenService(TeacherVoteTokenRepository teacherVoteTokenRepository) {
        this.teacherVoteTokenRepository = teacherVoteTokenRepository;
    }

    @Transactional
    public TeacherVoteToken createToken(String teacherName) {
        return teacherVoteTokenRepository.save(newToken(teacherName, Instant.now()));
    }

    @Transactional
    public List<TeacherVoteToken> createTokens(int count) {
        if (count < 1 || count > 100) {
            throw new IllegalArgumentException("Choose a whole number of tokens from 1 to 100.");
        }
        Instant now = Instant.now();
        List<TeacherVoteToken> tokens = new ArrayList<>(count);
        for (int index = 0; index < count; index++) {
            tokens.add(newToken("teacher", now));
        }
        return teacherVoteTokenRepository.saveAll(tokens);
    }

    private TeacherVoteToken newToken(String teacherName, Instant now) {
        return new TeacherVoteToken(
                UUID.randomUUID().toString(), now, now.plusSeconds(3 * 60 * 60), "admin", teacherName);
    }

    public List<TeacherVoteToken> findAll() {
        return teacherVoteTokenRepository.findAllByOrderByCreatedAtDescIdDesc();
    }

    public Optional<TeacherVoteToken> findByToken(String token) {
        return teacherVoteTokenRepository.findByToken(token);
    }

    public Optional<TeacherVoteToken> findValidToken(String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        return findByToken(token).filter(this::isActive);
    }

    public Optional<TeacherVoteToken> lockValidToken(String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        return teacherVoteTokenRepository.findByTokenForUpdate(token).filter(this::isActive);
    }

    private boolean isActive(TeacherVoteToken token) {
        return token.isActive() && token.getExpiresAt().isAfter(Instant.now());
    }

    public void recordVote(TeacherVoteToken token, String titleKey) {
        Set<String> entries = getVoteEntries(token);
        entries.add(titleKey);
        token.setVotedEntries(String.join(",", entries));
        token.setUsed(true);
        teacherVoteTokenRepository.save(token);
    }

    public Set<String> getVotedTitles(TeacherVoteToken token) {
        Set<String> titles = new LinkedHashSet<>();
        for (String entry : getVoteEntries(token)) {
            // Older records can include a candidate ID after the title.
            int separator = entry.lastIndexOf(':');
            if (separator >= 0 && entry.substring(separator + 1).matches("[0-9]+")) {
                entry = entry.substring(0, separator);
            }
            titles.add(entry);
        }
        return titles;
    }

    @Transactional
    public void deleteToken(Long id) {
        teacherVoteTokenRepository.deleteById(id);
    }

    private Set<String> getVoteEntries(TeacherVoteToken record) {
        String storedEntries = record.getVotedEntries();
        if (storedEntries == null || storedEntries.isBlank()) {
            return new LinkedHashSet<>();
        }

        Set<String> entries = new LinkedHashSet<>();
        for (String entry : storedEntries.split(",")) {
            if (entry != null && !entry.isBlank()) {
                entries.add(entry.trim().toLowerCase(Locale.ROOT));
            }
        }
        return entries;
    }
}
