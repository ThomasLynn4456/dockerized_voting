package com.voting.Gp3.repository;

import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import org.springframework.data.jpa.repository.JpaRepository;

import com.voting.Gp3.Title;

public interface TitleRepository extends JpaRepository<Title, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Title t order by t.id")
    List<Title> lockTitlesForPublication();

    Optional<Title> findByNameIgnoreCase(String name);
}
