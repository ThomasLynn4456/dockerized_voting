package com.voting.Gp3;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import com.voting.Gp3.config.VoterSchemaCompatibility;
import com.voting.Gp3.repository.VoterRepository;

@SpringBootTest
class VoterSchemaCompatibilityTest {
    @Autowired JdbcTemplate jdbc;
    @Autowired VoterRepository voters;
    @Autowired VoterSchemaCompatibility compatibility;

    @Test
    void legacyTelegramLinksConsolidateVoteHistoryAndAllowTelegramOnlyRegistration() {
        for (String column : List.of("phone_number", "username", "major", "telegram_chat_id")) {
            if (!hasColumn(column)) jdbc.execute("ALTER TABLE voter ADD COLUMN " + column + " VARCHAR(255) NULL");
        }
        for (String column : List.of("phone_number", "username", "major")) {
            jdbc.execute("ALTER TABLE voter MODIFY COLUMN " + column + " VARCHAR(255) NOT NULL DEFAULT ''");
        }

        String account = UUID.randomUUID().toString();
        String newAccount = UUID.randomUUID().toString();
        Long originalId = legacyVoter(account, false, "king");
        Long duplicateId = legacyVoter(account, true, "smart");
        Long unlinkedId = legacyVoter(null, true, "popular");
        try {
            compatibility.afterSingletonsInstantiated();
            compatibility.afterSingletonsInstantiated();

            Voter existing = voters.findByTelegramAccountId(account).orElseThrow();
            assertThat(existing.getId()).isEqualTo(originalId);
            assertThat(existing.isVerified()).isTrue();
            assertThat(existing.isHasVoted()).isTrue();
            assertThat(existing.getVotedTitles()).containsExactlyInAnyOrder("king", "smart");
            assertThat(voters.findById(duplicateId).orElseThrow().getVotedTitles()).containsExactly("smart");
            assertThat(voters.findById(unlinkedId).orElseThrow().getVotedTitles()).containsExactly("popular");
            assertThat(voters.findById(unlinkedId).orElseThrow().getTelegramAccountId()).isNull();
            assertThat(jdbc.queryForObject("SELECT telegram_chat_id FROM voter WHERE id = ?", String.class, duplicateId))
                    .isEqualTo(account);
            assertThat(jdbc.queryForObject("SELECT username FROM voter WHERE id = ?", String.class, originalId))
                    .isEqualTo("Existing student");

            Voter fresh = voters.saveAndFlush(new Voter(newAccount));
            for (String column : List.of("phone_number", "username", "major")) {
                assertThat(jdbc.queryForObject("SELECT " + column + " FROM voter WHERE id = ?", String.class, fresh.getId()))
                        .isNull();
            }
        } finally {
            voters.deleteAllById(List.of(originalId, duplicateId, unlinkedId));
            voters.findByTelegramAccountId(newAccount).ifPresent(voters::delete);
        }
    }

    private boolean hasColumn(String column) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'voter' AND COLUMN_NAME = ?
                """, Integer.class, column) > 0;
    }

    private Long legacyVoter(String account, boolean verified, String title) {
        String phone = UUID.randomUUID().toString();
        jdbc.update("""
                INSERT INTO voter (phone_number, username, major, telegram_chat_id, verified, has_voted)
                VALUES (?, 'Existing student', 'Existing major', ?, ?, ?)
                """, phone, account, verified, verified);
        Long id = jdbc.queryForObject("SELECT id FROM voter WHERE phone_number = ?", Long.class, phone);
        jdbc.update("INSERT INTO voter_voted_titles (voter_id, title_name) VALUES (?, ?)", id, title);
        return id;
    }
}
