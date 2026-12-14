package com.voting.Gp3.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.voting.Gp3.entity.TeacherVoteToken;

import jakarta.persistence.LockModeType;

public interface TeacherVoteTokenRepository extends JpaRepository<TeacherVoteToken, Long> {
    Optional<TeacherVoteToken> findByToken(String token);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from TeacherVoteToken t where t.token = :token")
    Optional<TeacherVoteToken> findByTokenForUpdate(@Param("token") String token);

    List<TeacherVoteToken> findAllByOrderByCreatedAtDescIdDesc();
    List<TeacherVoteToken> findByExpiresAtBefore(Instant now);
}
