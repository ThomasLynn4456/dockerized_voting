package com.voting.Gp3.controller;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.voting.Gp3.Candidate;
import com.voting.Gp3.Title;
import com.voting.Gp3.TitleCandidate;
import com.voting.Gp3.Voter;
import com.voting.Gp3.entity.ElectionSetting;
import com.voting.Gp3.entity.PublishedTitleResult;
import com.voting.Gp3.entity.TeacherVoteToken;
import com.voting.Gp3.repository.CandidateRepository;
import com.voting.Gp3.repository.PublishedTitleResultRepository;
import com.voting.Gp3.repository.TitleCandidateRepository;
import com.voting.Gp3.repository.TitleRepository;
import com.voting.Gp3.repository.VoterRepository;
import com.voting.Gp3.service.ElectionSettingService;
import com.voting.Gp3.service.TeacherVoteTokenService;
import com.voting.Gp3.service.TitleTableService;

import jakarta.servlet.http.HttpSession;

@RestController
@RequestMapping("/api/titles")
public class TitleController {

    private final TitleRepository titleRepository;
    private final CandidateRepository candidateRepository;
    private final TitleCandidateRepository titleCandidateRepository;
    private final TitleTableService titleTableService;
    private final VoterRepository voterRepository;
    private final TeacherVoteTokenService teacherVoteTokenService;
    private final PublishedTitleResultRepository publishedTitleResultRepository;
    private final ElectionSettingService electionSettingService;

    public TitleController(
            TitleRepository titleRepository,
            CandidateRepository candidateRepository,
            TitleCandidateRepository titleCandidateRepository,
            TitleTableService titleTableService,
            VoterRepository voterRepository,
            TeacherVoteTokenService teacherVoteTokenService,
            PublishedTitleResultRepository publishedTitleResultRepository,
            ElectionSettingService electionSettingService
    ) {
        this.titleRepository = titleRepository;
        this.candidateRepository = candidateRepository;
        this.titleCandidateRepository = titleCandidateRepository;
        this.titleTableService = titleTableService;
        this.voterRepository = voterRepository;
        this.teacherVoteTokenService = teacherVoteTokenService;
        this.publishedTitleResultRepository = publishedTitleResultRepository;
        this.electionSettingService = electionSettingService;
    }

    // Get all titles
    @GetMapping
    public List<Title> getTitles() {
        return titleRepository.findAll();
    }

    @GetMapping("/summary")
    public Map<String, Integer> getVoteSummary() {
        return titleTableService.getAllVoteTotals();
    }

    @GetMapping("/totals")
    public Map<String, Map<String, Integer>> getTitleVoteTotals() {
        java.util.LinkedHashMap<String, Map<String, Integer>> totals = new java.util.LinkedHashMap<>();
        for (Title title : titleRepository.findAll()) {
            totals.put(title.getName(), titleTableService.getTitleVoteTotals(title));
        }
        return totals;
    }

    // Create new title
    @PostMapping
    @Transactional
    public ResponseEntity<?> createTitle(@RequestBody Title title) {

        if (title.getName() == null || title.getName().isBlank()) {
            return ResponseEntity
                    .badRequest()
                    .body("Title name is required.");
        }

        String titleName = title.getName().trim();

        if (titleRepository.findByNameIgnoreCase(titleName).isPresent()) {
            return ResponseEntity
                    .status(HttpStatus.CONFLICT)
                    .body("That title already exists.");
        }

        title.setName(titleName);

        if (title.getGender() == null || title.getGender().isBlank()) {
            title.setGender("Male");
        } else {
            title.setGender(title.getGender().trim());
        }

        Title savedTitle = titleRepository.save(title);

        // Create separate table for this title if service exists
        if (titleTableService != null) {
            titleTableService.createTable(savedTitle);
        }

        // Add matching candidates
        for (Candidate candidate : candidateRepository.findAll()) {

            if (candidate.getGender() != null
                    && savedTitle.getGender()
                            .equalsIgnoreCase(candidate.getGender())) {

                if (titleTableService != null) {
                    titleTableService.addCandidate(
                            savedTitle,
                            candidate
                    );
                } else {
                    addLink(savedTitle, candidate);
                }
            }
        }

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(savedTitle);
    }

    // Create TitleCandidate relationship
    private void addLink(Title title, Candidate candidate) {

        TitleCandidate link = new TitleCandidate();

        link.setTitle(title);
        link.setCandidate(candidate);
        link.setNo(candidate.getNo());
        link.setVotes(0);

        titleCandidateRepository.save(link);
    }

    // Delete title
    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> deleteTitle(
            @PathVariable Long id
    ) {

        return titleRepository.findById(id)
                .map(title -> {

                    if (titleTableService != null) {
                        titleTableService.dropTable(title);
                    } else {
                        titleCandidateRepository.deleteByTitle(title);
                    }

                    publishedTitleResultRepository.deleteByTitle(title);
                    titleRepository.delete(title);

                    return ResponseEntity
                            .noContent()
                            .<Void>build();
                })
                .orElse(
                        ResponseEntity
                                .notFound()
                                .build()
                );
    }

    private String normalizeTitleKey(String titleName) {
        return titleName == null ? "" : titleName.trim().toLowerCase(Locale.ROOT);
    }

    @GetMapping("/voting-time")
    public ResponseEntity<?> getVotingTime() {
        return scheduleResponse(electionSettingService.getSetting());
    }

    private ResponseEntity<?> scheduleResponse(ElectionSetting setting) {
        Instant now = Instant.now();
        Instant deadline = setting.getVotingDeadline();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of(
                "deadline", deadline == null ? "" : deadline.toString(),
                "isClosed", setting.isClosedAt(now),
                "votingClosed", setting.isVotingClosed(),
                "serverTime", now.toString()));
    }

    @PutMapping("/voting-time")
    public ResponseEntity<?> updateVotingTime(@RequestBody Map<String, Object> payload) {
        Object deadlineValue = payload.get("deadline");
        Object closedValue = payload.get("closed");
        if ((deadlineValue != null && !(deadlineValue instanceof String))
                || (closedValue != null && !(closedValue instanceof Boolean))) {
            return ResponseEntity.badRequest().body("Use an ISO datetime for deadline and a boolean for closed.");
        }
        String value = (String) deadlineValue;
        try {
            Instant deadline = value == null || value.isBlank() ? null : Instant.parse(value);
            return scheduleResponse(electionSettingService.updateSetting(deadline, (Boolean) closedValue,
                    payload.containsKey("deadline")));
        } catch (java.time.format.DateTimeParseException ex) {
            return ResponseEntity.badRequest().body("Invalid ISO datetime format for deadline.");
        }
    }

    @GetMapping("/result-leaders")
    public List<Map<String, Object>> getPublishedResults() {
        return publishedTitleResultRepository.findAllByOrderByPublishedAtDesc().stream()
                .map(result -> Map.<String, Object>of(
                        "title", result.getTitle().getName(),
                        "candidateId", result.getCandidate().getId(),
                        "studentWeight", result.getStudentWeight(),
                        "teacherWeight", result.getTeacherWeight(),
                        "publishedAt", result.getPublishedAt().toString()))
                .toList();
    }

    public record PublicationRequest(Integer studentWeight, Integer teacherWeight, Long candidateId) {}

    @PutMapping("/{name}/result-leader")
    @Transactional
    public ResponseEntity<?> publishWeightedLeader(@PathVariable String name, @RequestBody PublicationRequest payload) {
        // A candidate can win only one title, even when two administrators publish simultaneously.
        Title title = titleRepository.lockTitlesForPublication().stream()
                .filter(item -> item.getName().equalsIgnoreCase(name)).findFirst().orElse(null);
        if (title == null) {
            return ResponseEntity.notFound().build();
        }

        if (payload == null || payload.studentWeight() == null || payload.teacherWeight() == null
                || payload.studentWeight() < 0 || payload.studentWeight() > 100
                || payload.teacherWeight() != 100 - payload.studentWeight()) {
            return ResponseEntity.badRequest().body("Student and teacher weights must be non-negative and total 100.");
        }
        var weights = electionSettingService.getVoteWeights();
        int studentWeight = weights.student();
        int teacherWeight = weights.teacher();
        if (payload.studentWeight() != studentWeight) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body("Vote weights have changed. Refresh the dashboard and review the rankings before publishing.");
        }
        Long requestedCandidateId = payload.candidateId();

        Candidate leader = null;
        double highestScore = Double.NEGATIVE_INFINITY;
        double highestTeacherVotes = Double.NEGATIVE_INFINITY;
        boolean preferTeacherOnTie = studentWeight == 50 && teacherWeight == 50;
        Set<Long> candidatesAlreadyWinningOtherTitles = publishedTitleResultRepository
                .findAllByOrderByPublishedAtDesc().stream()
                .filter(result -> !result.getTitle().getId().equals(title.getId()))
                .map(result -> result.getCandidate().getId())
                .collect(Collectors.toSet());
        List<Map<String, Object>> rows = titleTableService.rows(title);
        double totalStudentVotes = rows.stream()
                .mapToDouble(row -> ((Number) row.get("student_votes")).doubleValue())
                .sum();
        double totalTeacherVotes = rows.stream()
                .mapToDouble(row -> ((Number) row.get("teacher_votes")).doubleValue())
                .sum();

        if (requestedCandidateId != null) {
            boolean registered = rows.stream().anyMatch(row ->
                    ((Number) row.get("candidate_id")).longValue() == requestedCandidateId);
            if (!registered || candidatesAlreadyWinningOtherTitles.contains(requestedCandidateId)) {
                return ResponseEntity.badRequest().body("The selected candidate cannot be published for this title.");
            }
            leader = candidateRepository.findById(requestedCandidateId).orElse(null);
            if (leader == null) {
                return ResponseEntity.badRequest().body("The selected candidate could not be found.");
            }
        }

        for (Map<String, Object> row : rows) {
            if (requestedCandidateId != null) {
                break;
            }
            long candidateId = ((Number) row.get("candidate_id")).longValue();
            if (candidatesAlreadyWinningOtherTitles.contains(candidateId)) {
                continue;
            }
            double candidateTeacherVotes = ((Number) row.get("teacher_votes")).doubleValue();
            double studentScore = totalStudentVotes == 0 ? 0
                    : ((Number) row.get("student_votes")).doubleValue() / totalStudentVotes * studentWeight;
            double teacherScore = totalTeacherVotes == 0 ? 0
                    : candidateTeacherVotes / totalTeacherVotes * teacherWeight;
            double score = studentScore + teacherScore;
            boolean hasHigherScore = score > highestScore;
            boolean winsTeacherTieBreak = preferTeacherOnTie
                    && Math.abs(score - highestScore) < 0.000001
                    && candidateTeacherVotes > highestTeacherVotes;
            if (hasHigherScore || winsTeacherTieBreak) {
                leader = candidateRepository.findById(candidateId).orElse(null);
                highestScore = score;
                highestTeacherVotes = candidateTeacherVotes;
            }
        }

        if (leader == null) {
            return ResponseEntity.badRequest().body("This title has no available candidate. A candidate can win only one title.");
        }

        PublishedTitleResult result = publishedTitleResultRepository.findByTitle(title)
                .orElseGet(PublishedTitleResult::new);
        result.setTitle(title);
        result.setCandidate(leader);
        result.setStudentWeight(studentWeight);
        result.setTeacherWeight(teacherWeight);
        result.setPublishedAt(Instant.now());
        publishedTitleResultRepository.save(result);

        return ResponseEntity.ok(Map.of(
                "title", title.getName(),
                "candidateId", leader.getId(),
                "studentWeight", studentWeight,
                "teacherWeight", teacherWeight));
    }

    @DeleteMapping("/{name}/result-leader")
    @Transactional
    public ResponseEntity<Void> removePublishedLeader(@PathVariable String name) {
        Title title = titleRepository.findByNameIgnoreCase(name).orElse(null);
        if (title == null) {
            return ResponseEntity.notFound().build();
        }
        publishedTitleResultRepository.deleteByTitle(title);
        return ResponseEntity.noContent().build();
    }

    // Vote for candidate
    @PutMapping("/{name}/candidates/{candidateId}/vote")
    // The deadline lookup reads before the voter lock. Read the title history
    // from the latest committed state after waiting for a concurrent vote.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ResponseEntity<?> vote(
            @PathVariable String name,
            @PathVariable Long candidateId,
            HttpSession session
    ) {

        if (electionSettingService.isVotingClosed()) {
            return ResponseEntity
                    .status(HttpStatus.FORBIDDEN)
                    .body("Voting is closed.");
        }

        Object studentId = session.getAttribute(
                "verifiedStudentId"
        );

        if (studentId == null) {
            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("Student OTP verification is required");
        }

        Voter voter = voterRepository
                .findByIdForUpdate((Long) studentId)
                .orElse(null);

        if (voter == null || !voter.isVerified()) {
            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body("Student OTP verification is required");
        }

        Title title = titleRepository.findByNameIgnoreCase(name).orElse(null);
        if (title == null) {
            return ResponseEntity
                    .notFound()
                    .build();
        }

        String titleKey = normalizeTitleKey(title.getName());

        if (voter.getVotedTitles().contains(titleKey)) {
            return ResponseEntity
                    .status(HttpStatus.CONFLICT)
                    .body("You have already voted in title: " + title.getName());
        }

        int voteCount;
        try {
            voteCount = titleTableService.vote(title, candidateId, "student");
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ex.getMessage());
        }

        voter.getVotedTitles().add(titleKey);

        List<Title> allTitles = titleRepository.findAll();
        boolean allTitlesVoted = !allTitles.isEmpty() && allTitles.stream()
                .allMatch(t -> voter.getVotedTitles().contains(normalizeTitleKey(t.getName())));

        voter.setHasVoted(allTitlesVoted);

        voterRepository.save(voter);

        return ResponseEntity.ok(Map.of(
            "voteCount", voteCount,
            "hasVoted", voter.isHasVoted(),
            "votedTitles", voter.getVotedTitles()
        ));
    }

    @PutMapping("/teacher/{name}/candidates/{candidateId}/vote")
    @Transactional
    public ResponseEntity<?> teacherVote(
            @PathVariable String name,
            @PathVariable Long candidateId,
            HttpSession session
    ) {
        return recordTeacherVote(name, candidateId, session);
    }

    @PutMapping("/teacher/{name}/voteAll")
    @Transactional
    public ResponseEntity<?> teacherVoteAll(@PathVariable String name, HttpSession session) {
        return recordTeacherVote(name, null, session);
    }

    private ResponseEntity<?> recordTeacherVote(String name, Long candidateId, HttpSession session) {
        if (electionSettingService.isVotingClosed()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Voting is closed.");
        }

        String sessionToken = (String) session.getAttribute("verifiedTeacherToken");
        TeacherVoteToken token = teacherVoteTokenService.lockValidToken(sessionToken).orElse(null);
        if (token == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Teacher token verification is required");
        }

        Title title = titleRepository.findByNameIgnoreCase(name).orElse(null);
        if (title == null) {
            return ResponseEntity.notFound().build();
        }

        String titleKey = normalizeTitleKey(title.getName());
        if (teacherVoteTokenService.getVotedTitles(token).contains(titleKey)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body("This teacher has already voted in title: " + title.getName());
        }

        Map<String, Object> result = new java.util.HashMap<>();
        if (candidateId == null) {
            titleTableService.teacherVoteAllCandidates(title);
            result.put("message", "Teacher votes added for all candidates in title: " + title.getName());
        } else {
            try {
                result.put("voteCount", titleTableService.vote(title, candidateId, "teacher"));
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ex.getMessage());
            }
        }

        teacherVoteTokenService.recordVote(token, titleKey);
        result.put("votedTitles", teacherVoteTokenService.getVotedTitles(token));
        return ResponseEntity.ok(result);
    }
}
