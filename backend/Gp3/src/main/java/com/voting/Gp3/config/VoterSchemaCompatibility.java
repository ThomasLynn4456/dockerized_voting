package com.voting.Gp3.config;

import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Allows phone-only sign-in on databases created before student profile fields were removed. */
@Component
public class VoterSchemaCompatibility implements ApplicationRunner {
    private final JdbcTemplate jdbc;

    public VoterSchemaCompatibility(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        for (String column : List.of("username", "major")) {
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
    }
}
