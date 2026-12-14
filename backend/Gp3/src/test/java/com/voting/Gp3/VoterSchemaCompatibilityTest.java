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
    void upgradingAnExistingDatabasePreservesStudentsAndVotesAndAllowsPhoneOnlyRegistration() {
        for (String column : List.of("username", "major")) {
            Integer exists = jdbc.queryForObject("""
                    SELECT COUNT(*) FROM information_schema.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'voter' AND COLUMN_NAME = ?
                    """, Integer.class, column);
            if (exists == 0) jdbc.execute("ALTER TABLE voter ADD COLUMN " + column + " VARCHAR(255) NOT NULL DEFAULT ''");
            else jdbc.execute("ALTER TABLE voter MODIFY COLUMN " + column + " VARCHAR(255) NOT NULL DEFAULT ''");
        }
        String oldPhone = UUID.randomUUID().toString();
        String newPhone = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO voter (phone_number, username, major, verified, has_voted) VALUES (?, ?, ?, true, true)",
                oldPhone, "Existing student", "Existing major");
        Long oldId = voters.findByPhoneNumber(oldPhone).orElseThrow().getId();
        jdbc.update("INSERT INTO voter_voted_titles (voter_id, title_name) VALUES (?, ?)", oldId, "Preserved title");
        try {
            compatibility.run(null);
            compatibility.run(null);
            Voter existing = voters.findByPhoneNumber(oldPhone).orElseThrow();
            assertThat(existing.getId()).isEqualTo(oldId);
            assertThat(existing.isVerified()).isTrue();
            assertThat(existing.isHasVoted()).isTrue();
            assertThat(existing.getVotedTitles()).containsExactly("Preserved title");
            assertThat(jdbc.queryForObject("SELECT username FROM voter WHERE id = ?", String.class, oldId))
                    .isEqualTo("Existing student");
            Voter fresh = voters.saveAndFlush(new Voter(newPhone));
            assertThat(fresh.getId()).isNotNull();
            for (String column : List.of("username", "major")) {
                assertThat(jdbc.queryForObject("""
                        SELECT IS_NULLABLE FROM information_schema.COLUMNS
                        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'voter' AND COLUMN_NAME = ?
                        """, String.class, column)).isEqualTo("YES");
                assertThat(jdbc.queryForObject("SELECT " + column + " FROM voter WHERE id = ?", String.class, fresh.getId()))
                        .isNull();
            }
        } finally {
            voters.findByPhoneNumber(oldPhone).ifPresent(voters::delete);
            voters.findByPhoneNumber(newPhone).ifPresent(voters::delete);
        }
    }
}
