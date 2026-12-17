package com.voting.Gp3;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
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
import org.springframework.mock.web.MockMultipartFile;

import com.voting.Gp3.controller.CandidateController;
import com.voting.Gp3.controller.CandidateController.GalleryEdit;
import com.voting.Gp3.controller.TitleController;
import com.voting.Gp3.entity.CandidateImage;
import com.voting.Gp3.entity.TeacherVoteToken;
import com.voting.Gp3.repository.CandidateImageRepository;
import com.voting.Gp3.repository.TitleRepository;
import com.voting.Gp3.repository.VoterRepository;
import com.voting.Gp3.service.ElectionSettingService;
import com.voting.Gp3.service.ImageStorageService.InvalidImageException;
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
    @Autowired
    private VoterRepository voterRepository;
    @Autowired
    private ElectionSettingService electionSettingService;
    @Autowired
    private CandidateImageRepository candidateImageRepository;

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
    void listingCandidatesKeepsGalleriesGroupedAndInDisplayOrder() {
        String title = uniqueTitleName();
        Candidate first = createCandidate(2317, List.of(title));
        Candidate second = createCandidate(2318, List.of(title));
        Candidate third = createCandidate(2319, List.of(title));
        try {
            candidateImageRepository.saveAll(List.of(
                    galleryPhoto(first, "first-last.jpg", 1),
                    galleryPhoto(second, "second-only.jpg", 0),
                    galleryPhoto(first, "first-start.jpg", 0),
                    galleryPhoto(first, "first-next.jpg", 0)
            ));
            List<Candidate> listed = candidateController.getCandidates();
            assertThat(listed).filteredOn(item -> item.getId().equals(first.getId())).singleElement()
                    .satisfies(item -> assertThat(item.getGallery()).containsExactly("first-start.jpg", "first-next.jpg", "first-last.jpg"));
            assertThat(listed).filteredOn(item -> item.getId().equals(second.getId())).singleElement()
                    .satisfies(item -> assertThat(item.getGallery()).containsExactly("second-only.jpg"));
            assertThat(listed).filteredOn(item -> item.getId().equals(third.getId())).singleElement()
                    .satisfies(item -> assertThat(item.getGallery()).isEmpty());
        } finally {
            candidateImageRepository.deleteAll(candidateImageRepository.findAllByCandidateOrderByDisplayOrderAscIdAsc(first));
            candidateImageRepository.deleteAll(candidateImageRepository.findAllByCandidateOrderByDisplayOrderAscIdAsc(second));
            candidateController.deleteCandidate(first.getId());
            candidateController.deleteCandidate(second.getId());
            candidateController.deleteCandidate(third.getId());
            titleController.deleteTitle(findTitle(title).getId());
        }
    }

    private CandidateImage galleryPhoto(Candidate candidate, String imagePath, int order) {
        CandidateImage photo = new CandidateImage();
        photo.setCandidate(candidate);
        photo.setImagePath(imagePath);
        photo.setDisplayOrder(order);
        return photo;
    }

    @Test
    void simultaneousSessionsForOneStudentCountOnlyOneVotePerTitle() throws Exception {
        String titleName = uniqueTitleName();
        Candidate candidate = createCandidate(2314, List.of(titleName));
        Voter voter = new Voter(UUID.randomUUID().toString());
        voter.setVerified(true);
        Long voterId = voterRepository.save(voter).getId();
        electionSettingService.updateSetting(null, false);
        MockHttpSession firstSession = new MockHttpSession();
        MockHttpSession secondSession = new MockHttpSession();
        firstSession.setAttribute("verifiedStudentId", voterId);
        secondSession.setAttribute("verifiedStudentId", voterId);

        try (var executor = Executors.newFixedThreadPool(2)) {
            var start = new CountDownLatch(1);
            var first = executor.submit(() -> {
                start.await();
                return titleController.vote(titleName, candidate.getId(), firstSession).getStatusCode();
            });
            var second = executor.submit(() -> {
                start.await();
                return titleController.vote(titleName, candidate.getId(), secondSession).getStatusCode();
            });
            start.countDown();

            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);
            assertThat(titleTableService.getTitleVoteTotals(findTitle(titleName))).containsEntry("student", 1);
            assertThat(voterRepository.findById(voterId).orElseThrow().getVotedTitles()).containsExactly(titleName);
        } finally {
            electionSettingService.updateSetting(null, true);
            voterRepository.deleteById(voterId);
            candidateController.deleteCandidate(candidate.getId());
            titleController.deleteTitle(findTitle(titleName).getId());
        }
    }

    @Test
    void simultaneousTeacherSubmissionsCanCountOnlyOncePerTitle() throws Exception {
        String titleName = uniqueTitleName();
        Candidate candidate = createCandidate(2311, List.of(titleName));
        TeacherVoteToken token = teacherVoteTokenService.createToken("Test teacher");
        electionSettingService.updateSetting(null, false);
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
            electionSettingService.updateSetting(null, true);
            teacherVoteTokenService.deleteToken(token.getId());
            candidateController.deleteCandidate(candidate.getId());
            titleController.deleteTitle(findTitle(titleName).getId());
        }
    }

    @Test
    void startupClosesStudentAndTeacherVotingUntilExplicitlyReopened() {
        String titleName = uniqueTitleName();
        Candidate candidate = createCandidate(2315, List.of(titleName));
        TeacherVoteToken token = teacherVoteTokenService.createToken("Test teacher");
        Voter voter = new Voter(UUID.randomUUID().toString());
        voter.setVerified(true);
        Long voterId = voterRepository.save(voter).getId();
        MockHttpSession studentSession = new MockHttpSession();
        studentSession.setAttribute("verifiedStudentId", voterId);
        MockHttpSession teacherSession = teacherSession(token);
        Instant deadline = Instant.ofEpochSecond(Instant.now().plusSeconds(600).getEpochSecond());

        try {
            electionSettingService.updateSetting(deadline, false);
            electionSettingService.closeVotingOnStartup();
            assertThat(electionSettingService.getSetting().getVotingDeadline()).isEqualTo(deadline);
            assertThat(electionSettingService.isVotingClosed()).isTrue();
            assertThat(titleController.vote(titleName, candidate.getId(), studentSession).getStatusCode())
                    .isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(titleController.teacherVote(titleName, candidate.getId(), teacherSession).getStatusCode())
                    .isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(titleController.teacherVoteAll(titleName, teacherSession).getStatusCode())
                    .isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(titleTableService.getTitleVoteTotals(findTitle(titleName))).containsEntry("total", 0);

            electionSettingService.updateSetting(deadline.plusSeconds(60), null);
            assertThat(electionSettingService.isVotingClosed()).isTrue();
            electionSettingService.updateSetting(deadline, false);
            assertThat(titleController.vote(titleName, candidate.getId(), studentSession).getStatusCode())
                    .isEqualTo(HttpStatus.OK);
            assertThat(titleController.teacherVote(titleName, candidate.getId(), teacherSession).getStatusCode())
                    .isEqualTo(HttpStatus.OK);
            assertThat(titleTableService.getTitleVoteTotals(findTitle(titleName)))
                    .containsEntry("student", 1).containsEntry("teacher", 1);

            electionSettingService.updateSetting(Instant.now().minusSeconds(60), false);
            electionSettingService.updateSetting(null, null);
            assertThat(electionSettingService.isVotingClosed()).isTrue();
        } finally {
            electionSettingService.updateSetting(null, true);
            teacherVoteTokenService.deleteToken(token.getId());
            voterRepository.deleteById(voterId);
            candidateController.deleteCandidate(candidate.getId());
            titleController.deleteTitle(findTitle(titleName).getId());
        }
    }

    @Test
    void simultaneousPublicationsCannotAwardTwoTitlesToOneCandidate() throws Exception {
        String first = uniqueTitleName();
        String second = uniqueTitleName();
        Candidate candidate = createCandidate(2312, List.of(first, second));
        var weights = electionSettingService.getVoteWeights();
        var publication = new TitleController.PublicationRequest(weights.student(), weights.teacher(), candidate.getId());
        try (var executor = Executors.newFixedThreadPool(2)) {
            int staleStudentWeight = (weights.student() + 1) % 101;
            var stale = new TitleController.PublicationRequest(staleStudentWeight, 100 - staleStudentWeight, candidate.getId());
            assertThat(titleController.publishWeightedLeader(first, stale).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            var start = new CountDownLatch(1);
            var a = executor.submit(() -> {
                start.await();
                return titleController.publishWeightedLeader(first, publication).getStatusCode();
            });
            var b = executor.submit(() -> {
                start.await();
                return titleController.publishWeightedLeader(second, publication).getStatusCode();
            });
            start.countDown();
            assertThat(List.of(a.get(15, TimeUnit.SECONDS), b.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.BAD_REQUEST);
            assertThat(titleController.getPublishedResults()).filteredOn(result ->
                    first.equals(result.get("title")) || second.equals(result.get("title")))
                    .singleElement().satisfies(result -> assertThat(result).containsEntry("studentWeight", weights.student())
                            .containsEntry("teacherWeight", weights.teacher()));
        } finally {
            titleController.removePublishedLeader(first);
            titleController.removePublishedLeader(second);
            candidateController.deleteCandidate(candidate.getId());
            titleController.deleteTitle(findTitle(first).getId());
            titleController.deleteTitle(findTitle(second).getId());
        }
    }

    @Test
    void multipartEditorUpdatesTheWholeGalleryAndRollsBackAnInvalidPhoto() {
        String titleName = uniqueTitleName();
        Candidate profile = new Candidate();
        profile.setNo(2345);
        profile.setGender("Male");
        profile.setName("Original candidate name");
        profile.setCategories(List.of(titleName));
        byte[] png = Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==");
        var photo = new MockMultipartFile("photo", "candidate.png", "image/png", png);
        var galleryFile = new MockMultipartFile("galleryFiles", "gallery.png", "image/png", png);
        var svg = new MockMultipartFile("galleryFiles", "invalid.png", "image/png", "<svg/>".getBytes());
        var created = candidateController.createCandidateWithPhotos(profile, photo,
                new GalleryEdit(List.of(), Arrays.asList(null, null)), List.of(galleryFile, galleryFile));
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        Long id = ((Candidate) ((List<?>) created.getBody()).getFirst()).getId();
        try {
            Candidate original = listedCandidate(id);
            List<String> originalGallery = original.getGallery();
            assertThat(original.getPhoto()).endsWith(".png");
            assertThat(originalGallery).hasSize(2).doesNotHaveDuplicates();
            titleTableService.vote(findTitle(titleName), id, "student");

            profile.setName("Edited candidate name");
            assertThatThrownBy(() -> candidateController.updateCandidateWithPhotos(id, profile, null,
                    new GalleryEdit(originalGallery, Arrays.asList(originalGallery.getLast(), null, null)),
                    List.of(galleryFile, svg))).isInstanceOf(InvalidImageException.class);
            assertThat(listedCandidate(id).getGallery()).containsExactlyElementsOf(originalGallery);
            assertThat(listedCandidate(id).getName()).isEqualTo("Original candidate name");

            profile.setPhoto("");
            assertThat(candidateController.updateCandidateWithPhotos(id, profile, null,
                    new GalleryEdit(originalGallery, Arrays.asList(originalGallery.getLast(), null)),
                    List.of(galleryFile)).getStatusCode()).isEqualTo(HttpStatus.OK);
            Candidate updated = listedCandidate(id);
            assertThat(updated.getPhoto()).isNull();
            assertThat(updated.getName()).isEqualTo("Edited candidate name");
            assertThat(updated.getGallery()).hasSize(2).startsWith(originalGallery.getLast())
                    .doesNotContain(originalGallery.getFirst());
            assertThat(updated.getTitleStudentVoteCounts()).containsEntry(titleName, 1);
        } finally {
            candidateController.deleteCandidate(id);
            titleController.deleteTitle(findTitle(titleName).getId());
        }
    }

    private Candidate listedCandidate(Long id) {
        return candidateController.getCandidates().stream().filter(item -> id.equals(item.getId())).findFirst().orElseThrow();
    }

    @Test
    void candidateEditorCanClearAnExistingPhoto() {
        String title = uniqueTitleName();
        Candidate candidate = createCandidate(2313, List.of(title));
        try {
            candidate.setPhoto("https://example.org/photo.jpg");
            candidateController.updateCandidate(candidate.getId(), candidate);
            candidate.setPhoto("");
            candidateController.updateCandidate(candidate.getId(), candidate);
            assertThat(candidateController.getCandidates()).filteredOn(item -> item.getId().equals(candidate.getId()))
                    .singleElement().satisfies(item -> assertThat(item.getPhoto()).isNull());
        } finally {
            candidateController.deleteCandidate(candidate.getId());
            titleController.deleteTitle(findTitle(title).getId());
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
