package com.voting.Gp3.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.Comparator;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import com.voting.Gp3.entity.TeacherVoteToken;

@SpringBootTest
class TeacherTokenServicePersistenceTest {

    @Autowired
    private TeacherVoteTokenService teacherVoteTokenService;

    @Test
    void shouldPersistGeneratedTeacherTokenAndAllowDeletion() {
        TeacherVoteToken token = teacherVoteTokenService.createToken("Prof. Smith");

        assertThat(token).isNotNull();
        assertThat(token.getId()).isNotNull();
        assertThat(token.getToken()).isNotBlank();
        assertThat(teacherVoteTokenService.findByToken(token.getToken())).isPresent();

        teacherVoteTokenService.deleteToken(token.getId());

        assertThat(teacherVoteTokenService.findByToken(token.getToken())).isEmpty();
    }

    @Test
    void shouldPersistDistinctBatchTokensWithTheSameExpiry() {
        List<TeacherVoteToken> tokens = teacherVoteTokenService.createTokens(3);
        try {
            assertThat(tokens).hasSize(3);
            assertThat(tokens).extracting(TeacherVoteToken::getToken).doesNotHaveDuplicates();
            assertThat(tokens).extracting(TeacherVoteToken::getCreatedAt).containsOnly(tokens.getFirst().getCreatedAt());
            for (TeacherVoteToken token : tokens) {
                assertThat(token.getId()).isNotNull();
                assertThat(token.isActive()).isTrue();
                assertThat(token.isUsed()).isFalse();
                assertThat(Duration.between(token.getCreatedAt(), token.getExpiresAt())).isEqualTo(Duration.ofHours(3));
                assertThat(teacherVoteTokenService.findValidToken(token.getToken())).isPresent();
            }
            assertThat(teacherVoteTokenService.findAll())
                    .filteredOn(token -> tokens.stream().anyMatch(created -> created.getId().equals(token.getId())))
                    .extracting(TeacherVoteToken::getId).isSortedAccordingTo(Comparator.reverseOrder());
        } finally {
            tokens.forEach(token -> teacherVoteTokenService.deleteToken(token.getId()));
        }
    }

    @Test
    void shouldRejectInvalidBatchSizesWithoutSavingTokens() {
        int originalCount = teacherVoteTokenService.findAll().size();
        assertThatThrownBy(() -> teacherVoteTokenService.createTokens(0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> teacherVoteTokenService.createTokens(101)).isInstanceOf(IllegalArgumentException.class);
        assertThat(teacherVoteTokenService.findAll()).hasSize(originalCount);
    }
}
