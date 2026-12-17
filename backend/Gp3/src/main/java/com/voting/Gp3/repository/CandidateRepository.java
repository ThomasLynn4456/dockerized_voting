package com.voting.Gp3.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.voting.Gp3.Candidate;
import jakarta.persistence.LockModeType;

public interface CandidateRepository extends JpaRepository<Candidate, Long> {
    List<Candidate> findByNameAndNoAndGender(String name, Integer no, String gender);
    boolean existsByNoAndGenderIgnoreCase(Integer no, String gender);
    boolean existsByNoAndGenderIgnoreCaseAndIdNot(Integer no, String gender, Long id);
    boolean existsByPhoto(String photo);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select candidate from Candidate candidate where candidate.id = :id")
    Optional<Candidate> findByIdForUpdate(@Param("id") Long id);
}
