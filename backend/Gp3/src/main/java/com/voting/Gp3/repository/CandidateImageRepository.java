package com.voting.Gp3.repository;

import java.util.List;
import com.voting.Gp3.Candidate;
import com.voting.Gp3.entity.CandidateImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CandidateImageRepository extends JpaRepository<CandidateImage, Long> {
    List<CandidateImage> findAllByCandidateOrderByDisplayOrderAscIdAsc(Candidate candidate);
    boolean existsByImagePath(String imagePath);

    @Query("""
            select image.candidate.id as candidateId, image.imagePath as imagePath
            from CandidateImage image
            order by image.displayOrder, image.id
            """)
    List<GalleryPath> findGalleryPaths();

    interface GalleryPath {
        Long getCandidateId();
        String getImagePath();
    }
}
