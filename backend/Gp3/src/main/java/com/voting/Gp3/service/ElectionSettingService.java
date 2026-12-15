package com.voting.Gp3.service;

import java.time.Instant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.voting.Gp3.entity.ElectionSetting;
import com.voting.Gp3.repository.ElectionSettingRepository;

import jakarta.annotation.PostConstruct;

@Service
public class ElectionSettingService {

    private final ElectionSettingRepository repository;

    public ElectionSettingService(ElectionSettingRepository repository) {
        this.repository = repository;
    }

    @PostConstruct
    public void closeVotingOnStartup() {
        ElectionSetting setting = getSetting();
        if (!setting.isVotingClosed()) {
            setting.setVotingClosed(true);
            repository.save(setting);
        }
    }

    public ElectionSetting getSetting() {
        return repository.findAll().stream().findFirst().orElseGet(() -> {
            ElectionSetting setting = new ElectionSetting();
            return repository.save(setting);
        });
    }

    public boolean isVotingClosed() {
        return getSetting().isClosedAt(Instant.now());
    }

    @Transactional
    public ElectionSetting updateSetting(Instant deadline, Boolean votingClosed) {
        ElectionSetting setting = getSetting();
        boolean wasClosed = setting.isClosedAt(Instant.now());
        setting.setVotingDeadline(deadline);
        setting.setVotingClosed(votingClosed == null ? wasClosed : votingClosed);
        return repository.save(setting);
    }
}
