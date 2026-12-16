package com.voting.Gp3.config;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import com.voting.Gp3.Voter;
import com.voting.Gp3.repository.VoterRepository;

/** Upgrades legacy voter identities before the application starts serving requests. */
@Component
public class VoterSchemaCompatibility implements SmartInitializingSingleton {
    private final JdbcTemplate jdbc;
    private final VoterRepository voters;
    private final TransactionTemplate transactions;

    public VoterSchemaCompatibility(JdbcTemplate jdbc, VoterRepository voters, TransactionTemplate transactions) {
        this.jdbc = jdbc;
        this.voters = voters;
        this.transactions = transactions;
    }

    @Override
    public void afterSingletonsInstantiated() {
        for (String column : List.of("phone_number", "username", "major")) {
            List<String> requiredColumns = jdbc.queryForList("""
                    SELECT COLUMN_NAME FROM information_schema.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'voter'
                    AND COLUMN_NAME = ? AND IS_NULLABLE = 'NO'
                    """, String.class, column);
            if (!requiredColumns.isEmpty()) {
                // Preserve legacy values and voting history; these columns are no longer mapped or used.
                jdbc.execute("ALTER TABLE voter MODIFY COLUMN " + column + " VARCHAR(255) NULL");
            }
        }

        Integer legacyColumnCount = jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'voter' AND COLUMN_NAME = 'telegram_chat_id'
                """, Integer.class);
        if (legacyColumnCount != null && legacyColumnCount > 0) {
            transactions.executeWithoutResult(status -> migrateLinkedVoters());
        }
    }

    private void migrateLinkedVoters() {
        Map<String, List<Long>> rowsByAccount = new LinkedHashMap<>();
        jdbc.query("""
                SELECT legacy.id, TRIM(legacy.telegram_chat_id) AS account_id
                FROM voter legacy
                WHERE TRIM(legacy.telegram_chat_id) <> '' AND NOT EXISTS (
                    SELECT 1 FROM voter current_voter
                    WHERE current_voter.telegram_account_id = TRIM(legacy.telegram_chat_id)
                )
                """, row -> {
            rowsByAccount.computeIfAbsent(row.getString("account_id"), accountId -> new ArrayList<>())
                    .add(row.getLong("id"));
        });

        for (var account : rowsByAccount.entrySet()) {
            List<Voter> legacyVoters = voters.findAllById(account.getValue());
            Voter canonical = legacyVoters.stream().min(Comparator.comparing(Voter::getId)).orElseThrow();
            canonical.setTelegramAccountId(account.getKey());
            for (Voter legacy : legacyVoters) {
                if (legacy == canonical) continue;
                canonical.getVotedTitles().addAll(legacy.getVotedTitles());
                canonical.setVerified(canonical.isVerified() || legacy.isVerified());
                canonical.setHasVoted(canonical.isHasVoted() || legacy.isHasVoted());
            }
        }
    }
}
