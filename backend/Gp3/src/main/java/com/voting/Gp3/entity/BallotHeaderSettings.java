package com.voting.Gp3.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

@Embeddable
public record BallotHeaderSettings(
        @Column(name = "ballot_title", length = 100) String title,
        @Column(name = "ballot_title_layout", length = 16) String layout,
        @Column(name = "ballot_title_font", length = 16) String font,
        @Column(name = "ballot_title_size") Integer fontSize,
        @Column(name = "ballot_logo_path", length = 500) String logoPath) {

    public static final BallotHeaderSettings DEFAULT =
            new BallotHeaderSettings("MTU Student King & Queen", "side-by-side", "bricolage", 44, null);
}
