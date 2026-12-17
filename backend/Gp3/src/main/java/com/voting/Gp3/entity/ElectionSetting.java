package com.voting.Gp3.entity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

@Entity
@DynamicUpdate
@Table(name = "election_settings")
public class ElectionSetting {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "voting_deadline")
    private Instant votingDeadline;

    @Column(name = "voting_closed", nullable = false)
    private boolean votingClosed = true;

    @Column(name = "ballot_theme_id", length = 40)
    private String ballotThemeId;

    @Column(name = "navbar_color_id", length = 40)
    private String navbarColorId;

    @Column(name = "home_decoration_id", length = 40)
    private String homeDecorationId;

    @Column(name = "student_vote_weight")
    private Integer studentVoteWeight;

    @Embedded
    private BallotHeaderSettings ballotHeader;

    @Column(name = "welcome_intro", length = 240)
    private String welcomeIntro;

    @Column(name = "welcome_image", length = 500)
    private String welcomeImage;

    @ElementCollection
    @CollectionTable(name = "home_gallery_photos", joinColumns = @JoinColumn(name = "settings_id"))
    @OrderColumn(name = "display_order")
    private List<HomeGalleryPhoto> homeGallery = new ArrayList<>();

    public ElectionSetting() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Instant getVotingDeadline() {
        return votingDeadline;
    }

    public void setVotingDeadline(Instant votingDeadline) {
        this.votingDeadline = votingDeadline;
    }

    public boolean isVotingClosed() {
        return votingClosed;
    }

    public String getBallotThemeId() {
        return ballotThemeId;
    }

    public void setBallotThemeId(String ballotThemeId) {
        this.ballotThemeId = ballotThemeId;
    }

    public String getNavbarColorId() {
        return navbarColorId;
    }

    public void setNavbarColorId(String navbarColorId) {
        this.navbarColorId = navbarColorId;
    }

    public String getHomeDecorationId() {
        return homeDecorationId;
    }

    public void setHomeDecorationId(String homeDecorationId) {
        this.homeDecorationId = homeDecorationId;
    }

    public Integer getStudentVoteWeight() {
        return studentVoteWeight;
    }

    public void setStudentVoteWeight(Integer studentVoteWeight) {
        this.studentVoteWeight = studentVoteWeight;
    }

    public BallotHeaderSettings getBallotHeader() {
        return ballotHeader == null ? BallotHeaderSettings.DEFAULT : ballotHeader;
    }

    public void setBallotHeader(BallotHeaderSettings ballotHeader) {
        this.ballotHeader = ballotHeader;
    }

    public String getWelcomeIntro() {
        return welcomeIntro;
    }

    public void setWelcomeIntro(String welcomeIntro) {
        this.welcomeIntro = welcomeIntro;
    }

    public String getWelcomeImage() {
        return welcomeImage;
    }

    public void setWelcomeImage(String welcomeImage) {
        this.welcomeImage = welcomeImage;
    }

    public List<HomeGalleryPhoto> getHomeGallery() {
        return List.copyOf(homeGallery);
    }

    public void setHomeGallery(List<HomeGalleryPhoto> photos) {
        homeGallery.clear();
        homeGallery.addAll(photos);
    }

    public boolean isClosedAt(Instant time) {
        return votingClosed || (votingDeadline != null && !time.isBefore(votingDeadline));
    }

    public void setVotingClosed(boolean votingClosed) {
        this.votingClosed = votingClosed;
    }
}
