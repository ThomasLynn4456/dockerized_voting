package com.voting.Gp3.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import com.voting.Gp3.entity.ElectionSetting;

import jakarta.persistence.LockModeType;

public interface ElectionSettingRepository extends JpaRepository<ElectionSetting, Long> {
    Optional<ElectionSetting> findFirstByOrderByIdAsc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<ElectionSetting> findTopByOrderByIdAsc();

    @Modifying
    @Transactional
    @Query("update ElectionSetting s set s.votingClosed = true where s.id = :id and s.votingClosed = false")
    void closeVoting(long id);
}
