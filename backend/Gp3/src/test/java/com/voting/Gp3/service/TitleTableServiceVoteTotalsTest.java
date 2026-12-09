package com.voting.Gp3.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import com.voting.Gp3.Candidate;
import com.voting.Gp3.Title;
import com.voting.Gp3.repository.CandidateRepository;
import com.voting.Gp3.repository.TitleRepository;

@SpringBootTest
@ActiveProfiles("test")
class TitleTableServiceVoteTotalsTest {

    @Autowired
    private CandidateRepository candidateRepository;

    @Autowired
    private TitleTableService titleTableService;

    @Autowired
    private TitleRepository titleRepository;

    @Test
    void shouldAggregateStudentAndTeacherVoteTotalsAcrossAllTitleTables() {
        Map<String, Integer> originalTotals = titleTableService.getAllVoteTotals();
        Title title = new Title();
        title.setName("totals_" + UUID.randomUUID().toString().replace("-", ""));
        title.setGender("Male");
        title = titleRepository.save(title);

        Candidate candidateOne = new Candidate();
        candidateOne.setNo(1);
        candidateOne.setName("Alpha");
        candidateOne.setGender("Male");

        Candidate candidateTwo = new Candidate();
        candidateTwo.setNo(2);
        candidateTwo.setName("Bravo");
        candidateTwo.setGender("Male");

        try {
            candidateRepository.save(candidateOne);
            candidateRepository.save(candidateTwo);
            titleTableService.createTable(title);
            titleTableService.addCandidate(title, candidateOne);
            titleTableService.addCandidate(title, candidateTwo);

            titleTableService.vote(title, candidateOne.getId(), "student");
            titleTableService.vote(title, candidateOne.getId(), "student");
            titleTableService.vote(title, candidateTwo.getId(), "teacher");

            Map<String, Integer> totals = titleTableService.getAllVoteTotals();
            assertNotNull(totals);
            assertEquals(originalTotals.get("student") + 2, totals.get("student"));
            assertEquals(originalTotals.get("teacher") + 1, totals.get("teacher"));
            assertEquals(originalTotals.get("total") + 3, totals.get("total"));
        } finally {
            titleTableService.dropTable(title);
            titleRepository.delete(title);
            if (candidateOne.getId() != null) candidateRepository.delete(candidateOne);
            if (candidateTwo.getId() != null) candidateRepository.delete(candidateTwo);
        }
    }
}
