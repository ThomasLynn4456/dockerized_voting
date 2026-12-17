package com.voting.Gp3.service;

import java.time.Instant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.voting.Gp3.entity.ElectionSetting;
import com.voting.Gp3.entity.BallotHeaderSettings;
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
        repository.closeVoting(getSetting().getId());
    }

    public ElectionSetting getSetting() {
        return repository.findFirstByOrderByIdAsc().orElseGet(() -> {
            ElectionSetting setting = new ElectionSetting();
            return repository.save(setting);
        });
    }

    @Transactional
    public void updateBallotTheme(String themeId) {
        getSetting().setBallotThemeId(themeId);
    }

    @Transactional
    public void updateBallotThemeAndNavbar(String themeId, String colorId) {
        ElectionSetting setting = getSetting();
        setting.setBallotThemeId(themeId);
        setting.setNavbarColorId(colorId);
    }

    @Transactional
    public void updateNavbarColor(String colorId) {
        getSetting().setNavbarColorId(colorId);
    }

    @Transactional
    public void updateHomeDecoration(String decorationId) {
        getSetting().setHomeDecorationId(decorationId);
    }

    public VoteWeights getVoteWeights() {
        Integer saved = getSetting().getStudentVoteWeight();
        int student = saved == null ? 60 : saved;
        return new VoteWeights(student, 100 - student);
    }

    @Transactional
    public VoteWeights updateVoteWeights(int student) {
        getSetting().setStudentVoteWeight(student);
        return new VoteWeights(student, 100 - student);
    }

    public record VoteWeights(int student, int teacher) {}

    @Transactional
    public String updateBallotHeader(BallotHeaderSettings header, boolean replaceLogo) {
        ElectionSetting setting = repository.findTopByOrderByIdAsc().orElseThrow();
        String previousLogo = setting.getBallotHeader().logoPath();
        setting.setBallotHeader(new BallotHeaderSettings(header.title(), header.layout(), header.font(),
                header.fontSize(), replaceLogo ? header.logoPath() : previousLogo));
        return replaceLogo ? previousLogo : null;
    }

    @Transactional
    public WelcomeUpdate updateWelcome(String intro, boolean replaceImage, String imagePath) {
        ElectionSetting setting = repository.findTopByOrderByIdAsc().orElseThrow();
        String previousImage = replaceImage ? setting.getWelcomeImage() : null;
        setting.setWelcomeIntro(intro);
        if (replaceImage) {
            setting.setWelcomeImage(imagePath);
        }
        return new WelcomeUpdate(setting, previousImage);
    }

    public record WelcomeUpdate(ElectionSetting setting, String previousImage) {}

    public boolean isVotingClosed() {
        return getSetting().isClosedAt(Instant.now());
    }

    @Transactional
    public ElectionSetting updateSetting(Instant deadline, Boolean votingClosed) {
        return updateSetting(deadline, votingClosed, true);
    }

    @Transactional
    public ElectionSetting updateSetting(Instant deadline, Boolean votingClosed, boolean replaceDeadline) {
        ElectionSetting setting = repository.findTopByOrderByIdAsc().orElseThrow();
        Instant now = Instant.now();
        boolean wasClosed = setting.isClosedAt(now);
        if (replaceDeadline) {
            setting.setVotingDeadline(deadline);
        } else if (Boolean.FALSE.equals(votingClosed) && setting.getVotingDeadline() != null
                && !now.isBefore(setting.getVotingDeadline())) {
            setting.setVotingDeadline(null);
        }
        setting.setVotingClosed(votingClosed == null ? wasClosed : votingClosed);
        return setting;
    }
}
