package com.voting.Gp3.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

@Embeddable
public record HomeGalleryPhoto(
        @Column(name = "photo_src", length = 500, nullable = false) String src,
        @Column(name = "photo_alt", length = 180, nullable = false) String alt) {}
