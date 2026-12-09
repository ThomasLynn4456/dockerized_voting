package com.voting.Gp3;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpSession;

import com.voting.Gp3.controller.CandidateController;
import com.voting.Gp3.controller.TitleController;
import com.voting.Gp3.entity.TeacherVoteToken;
import com.voting.Gp3.repository.TitleRepository;
import com.voting.Gp3.service.TeacherVoteTokenService;
import com.voting.Gp3.service.TitleTableService;

@SpringBootTest
class BallotIntegrationTest {
    @Autowired
    private CandidateController candidateController;
    @Autowired
    private TitleController titleController;
    @Autowired
    private TitleRepository titleRepository;
    @Autowired
    private TitleTableService titleTableService;
    @Autowired
    private TeacherVoteTokenService teacherVoteTokenService;

    @Test
    void listingCandidatesPreservesTitleAssignmentsAndCandidateNumbers() {
        String firstTitle = uniqueTitleName();
        String secondTitle = uniqueTitleName();
        Title title = new Title();
        title.setName(secondTitle);
        title.setGender("Male");
        assertThat(titleController.createTitle(title).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        Candidate candidate = createCandidate(2310, List.of(firstTitle, secondTitle));
        try {
            candidate.setCategories(List.of(firstTitle));
            assertThat(candidateController.updateCandidate(candidate.getId(), candidate).getStatusCode())
                    .isEqualTo(HttpStatus.OK);

            Candidate listed = candidateController.getCandidates().stream()
                    .filter(item -> item.getId().equals(candidate.getId()))
                    .findFirst().orElseThrow();
            assertThat(listed.getTitles()).containsExactly(firstTitle);
            assertThat(titleTableService.rows(findTitle(firstTitle))).singleElement()
                    .satisfies(row -> assertThat(row.get("no")).isEqualTo(2310));
            assertThat(titleTableService.rows(findTitle(secondTitle)))
                    .noneMatch(row -> candidate.getId().equals(row.get("candidate_id")));
        } finally {
            candidateController.deleteCandidate(candidate.getId());
            titleController.deleteTitle(findTitle(firstTitle).getId());
            titleController.deleteTitle(findTitle(secondTitle).getId());
        }
    }

    @Test
    void simultaneousTeacherSubmissionsCanCountOnlyOncePerTitle() throws Exception {
        String titleName = uniqueTitleName();
        Candidate candidate = createCandidate(2311, List.of(titleName));
        TeacherVoteToken token = teacherVoteTokenService.createToken("Test teacher");
        try (var executor = Executors.newFixedThreadPool(2)) {
            MockHttpSession singleVoteSession = teacherSession(token);
            MockHttpSession voteAllSession = teacherSession(token);
            CountDownLatch start = new CountDownLatch(1);
            var singleVote = executor.submit(() -> {
                start.await();
                return titleController.teacherVote(titleName, candidate.getId(), singleVoteSession).getStatusCode();
            });
            var voteAll = executor.submit(() -> {
                start.await();
                return titleController.teacherVoteAll(titleName, voteAllSession).getStatusCode();
            });
            start.countDown();

            assertThat(List.of(singleVote.get(15, TimeUnit.SECONDS), voteAll.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);
            assertThat(titleTableService.getTitleVoteTotals(findTitle(titleName))).containsEntry("teacher", 1);
            TeacherVoteToken savedToken = teacherVoteTokenService.findByToken(token.getToken()).orElseThrow();
            assertThat(savedToken.isUsed()).isTrue();
            assertThat(teacherVoteTokenService.getVotedTitles(savedToken)).containsExactly(titleName);
        } finally {
            teacherVoteTokenService.deleteToken(token.getId());
            candidateController.deleteCandidate(candidate.getId());
            titleController.deleteTitle(findTitle(titleName).getId());
        }
    }

    private Candidate createCandidate(int number, List<String> categories) {
        Candidate candidate = new Candidate();
        candidate.setName("Integration candidate");
        candidate.setGender("Male");
        candidate.setNo(number);
        candidate.setCategories(categories);
        var response = candidateController.createCandidate(candidate);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (Candidate) ((List<?>) response.getBody()).getFirst();
    }

    private Title findTitle(String name) {
        return titleRepository.findByNameIgnoreCase(name).orElseThrow();
    }

    private String uniqueTitleName() {
        return "test_" + UUID.randomUUID().toString().replace("-", "");
    }

    private MockHttpSession teacherSession(TeacherVoteToken token) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("verifiedTeacherToken", token.getToken());
        return session;
    }
}
