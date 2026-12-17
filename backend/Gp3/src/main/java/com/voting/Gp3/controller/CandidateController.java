package com.voting.Gp3.controller;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.voting.Gp3.Candidate;
import com.voting.Gp3.Title;
import com.voting.Gp3.TitleCandidate;
import com.voting.Gp3.entity.CandidateImage;
import com.voting.Gp3.repository.CandidateImageRepository;
import com.voting.Gp3.repository.CandidateRepository;
import com.voting.Gp3.repository.TitleCandidateRepository;
import com.voting.Gp3.repository.TitleRepository;
import com.voting.Gp3.service.ImageStorageService;
import com.voting.Gp3.service.ImageStorageService.InvalidImageException;
import com.voting.Gp3.service.TitleTableService;

@RestController
@RequestMapping("/api")
public class CandidateController {

    private final CandidateRepository candidateRepository;
    private final ImageStorageService imageStorageService;
    private final TitleRepository titleRepository;
    private final TitleCandidateRepository titleCandidateRepository;
    private final TitleTableService titleTableService;
    private final CandidateImageRepository candidateImageRepository;
    private final TransactionTemplate candidateCreationTransaction;

    public CandidateController(CandidateRepository candidateRepository, ImageStorageService imageStorageService) {
        this(candidateRepository, imageStorageService, null, null, null, null);
    }

    public CandidateController(CandidateRepository candidateRepository, ImageStorageService imageStorageService,
                               TitleRepository titleRepository, TitleCandidateRepository titleCandidateRepository) {
        this(candidateRepository, imageStorageService, titleRepository, titleCandidateRepository, null, null);
    }

    public CandidateController(CandidateRepository candidateRepository, ImageStorageService imageStorageService,
                               TitleRepository titleRepository, TitleCandidateRepository titleCandidateRepository,
                               TitleTableService titleTableService) {
        this(candidateRepository, imageStorageService, titleRepository, titleCandidateRepository, titleTableService, null);
    }

    public CandidateController(CandidateRepository candidateRepository, ImageStorageService imageStorageService,
                               TitleRepository titleRepository, TitleCandidateRepository titleCandidateRepository,
                               TitleTableService titleTableService, CandidateImageRepository candidateImageRepository) {
        this(candidateRepository, imageStorageService, titleRepository, titleCandidateRepository,
                titleTableService, candidateImageRepository, null);
    }

    @Autowired
    public CandidateController(CandidateRepository candidateRepository, ImageStorageService imageStorageService,
                               TitleRepository titleRepository, TitleCandidateRepository titleCandidateRepository,
                               TitleTableService titleTableService, CandidateImageRepository candidateImageRepository,
                               PlatformTransactionManager transactionManager) {
        this.candidateRepository = candidateRepository;
        this.imageStorageService = imageStorageService;
        this.titleRepository = titleRepository;
        this.titleCandidateRepository = titleCandidateRepository;
        this.titleTableService = titleTableService;
        this.candidateImageRepository = candidateImageRepository;
        this.candidateCreationTransaction = transactionManager == null ? null : new TransactionTemplate(transactionManager);
    }

    private List<String> getCategoriesForGender(String gender) {
        List<String> categoriesFromDb = new ArrayList<>();
        if (titleRepository != null) {
            for (Title title : titleRepository.findAll()) {
                if (title.getGender() != null && title.getGender().equalsIgnoreCase(gender)) {
                    categoriesFromDb.add(title.getName());
                }
            }
        }
        if (!categoriesFromDb.isEmpty()) {
            return categoriesFromDb;
        }

        if ("Male".equalsIgnoreCase(gender)) {
            return List.of("King", "Smart", "Mr. Popular");
        }

        if ("Female".equalsIgnoreCase(gender)) {
            return List.of("Queen", "Style", "Ms. Popular");
        }

        return List.of();
    }

    private List<String> normalizeCategories(List<String> rawCategories) {
        if (rawCategories == null || rawCategories.isEmpty()) {
            return List.of();
        }

        return rawCategories.stream()
            .filter(category -> category != null && !category.isBlank())
            .map(category -> category == null ? "" : category.trim())
            .distinct()
            .toList();
    }

    private String saveCandidateImageIfNeeded(String imageValue) {
        if (imageValue == null || imageValue.isBlank()) {
            return null;
        }

        String savedImage = imageStorageService.storeImageFromDataUrl(imageValue);
        return savedImage == null ? imageValue : savedImage;
    }

    private String resolvePhoto(Candidate candidate, CandidateUploads uploads) {
        return uploads != null && uploads.photo() != null
                ? writeUploadedImage(uploads.photo()) : saveCandidateImageIfNeeded(candidate.getPhoto());
    }

    private String writeUploadedImage(MultipartFile file) {
        try {
            String path = imageStorageService.storeRasterImage(file);
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) imageStorageService.deleteUnusedImage(path);
                }
            });
            return path;
        } catch (IOException error) {
            throw new UncheckedIOException("Could not save the uploaded photo.", error);
        }
    }

    private void applyGalleryEdit(Candidate candidate, CandidateUploads uploads) {
        if (uploads == null || uploads.gallery() == null) return;

        List<CandidateImage> existing = candidateImageRepository.findAllByCandidateOrderByDisplayOrderAscIdAsc(candidate);
        if (!existing.stream().map(CandidateImage::getImagePath).toList().equals(uploads.gallery().original())) {
            throw new GalleryChangedException();
        }

        Map<String, Deque<CandidateImage>> remaining = new LinkedHashMap<>();
        for (CandidateImage image : existing) {
            remaining.computeIfAbsent(image.getImagePath(), path -> new ArrayDeque<>()).add(image);
        }
        int fileIndex = 0;
        List<String> order = uploads.gallery().order();
        for (int position = 0; position < order.size(); position++) {
            String path = order.get(position);
            CandidateImage image;
            if (path == null) {
                image = new CandidateImage();
                image.setCandidate(candidate);
                image.setImagePath(writeUploadedImage(uploads.files().get(fileIndex++)));
            } else {
                Deque<CandidateImage> matches = remaining.get(path);
                image = matches == null ? null : matches.pollFirst();
                if (image == null) throw new InvalidImageException("A selected photo is missing from the candidate’s gallery.");
            }
            image.setDisplayOrder(position);
            candidateImageRepository.save(image);
        }
        for (Deque<CandidateImage> removed : remaining.values()) {
            for (CandidateImage image : removed) {
                candidateImageRepository.delete(image);
                removeImageAfterCommit(image.getImagePath());
            }
        }
    }

    private void removeImageAfterCommit(String path) {
        if (path == null || !path.startsWith("candidates_images/")) return;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                if (!candidateRepository.existsByPhoto(path) && !candidateImageRepository.existsByImagePath(path)) {
                    imageStorageService.deleteUnusedImage(path);
                }
            }
        });
    }

    public record GalleryEdit(List<String> original, List<String> order) {}

    private record CandidateUploads(MultipartFile photo, GalleryEdit gallery, List<MultipartFile> files) {
        private CandidateUploads {
            files = files == null ? List.of() : files;
            long newPhotoCount = 0;
            if (gallery != null) {
                if (gallery.original() == null || gallery.order() == null) {
                    throw new InvalidImageException("The gallery order is missing.");
                }
                newPhotoCount = gallery.order().stream().filter(Objects::isNull).count();
            }
            if (newPhotoCount != files.size()) throw new InvalidImageException("The gallery files do not match the photo order.");
        }
    }

    private static class GalleryChangedException extends RuntimeException {}

    @ExceptionHandler(GalleryChangedException.class)
    public ResponseEntity<String> galleryChanged() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body("This gallery changed while you were editing. Reopen the candidate to load the latest photos.");
    }

    @ExceptionHandler(ImageStorageService.InvalidImageException.class)
    public ResponseEntity<String> invalidCandidateImage(ImageStorageService.InvalidImageException error) {
        return ResponseEntity.badRequest().body(error.getMessage());
    }

    @GetMapping("/candidates")
    public List<Candidate> getCandidates() {
        List<Candidate> candidates = candidateRepository.findAll();
        if (candidates.isEmpty() || (titleTableService == null && titleRepository == null)) {
            return candidates;
        }

        Map<Long, Candidate> candidateMap = new LinkedHashMap<>();
        Map<Long, List<String>> galleries = new HashMap<>();
        if (candidateImageRepository != null) {
            for (var image : candidateImageRepository.findGalleryPaths()) {
                galleries.computeIfAbsent(image.getCandidateId(), id -> new ArrayList<>()).add(image.getImagePath());
            }
        }
        for (Candidate candidate : candidates) {
            Candidate copy = copyCandidate(candidate);
            copy.setGallery(galleries.get(copy.getId()));
            candidateMap.put(copy.getId(), copy);
        }

        if (titleTableService != null) {
            List<Title> allTitles = titleRepository.findAll();
            for (Title title : allTitles) {
                for (var row : titleTableService.rows(title)) {
                    Long candidateId = ((Number) row.get("candidate_id")).longValue();
                    Candidate existing = candidateMap.get(candidateId);
                    if (existing == null) continue;

                    existing.getTitles().add(title.getName());
                    Number votesNum = (Number) row.get("votes");
                    Number studentVotesNum = (Number) row.get("student_votes");
                    Number teacherVotesNum = (Number) row.get("teacher_votes");
                    Number noNum = (Number) row.get("no");

                    existing.getTitleVoteCounts().put(title.getName(), votesNum != null ? votesNum.intValue() : 0);
                    existing.getTitleStudentVoteCounts().put(title.getName(), studentVotesNum != null ? studentVotesNum.intValue() : 0);
                    existing.getTitleTeacherVoteCounts().put(title.getName(), teacherVotesNum != null ? teacherVotesNum.intValue() : 0);
                    existing.setCategory(existing.getCategory() == null ? title.getName() : existing.getCategory());
                    existing.setTitleName(existing.getTitleName() == null ? title.getName() : existing.getTitleName());
                    if (existing.getNo() == null && noNum != null) {
                        existing.setNo(noNum.intValue());
                    }
                    if (existing.getVotes() == null && votesNum != null) {
                        existing.setVotes(votesNum.intValue());
                    }
                }
            }
            return new ArrayList<>(candidateMap.values());
        }

        for (Candidate candidate : candidates) {
            Candidate existing = candidateMap.get(candidate.getId());
            List<TitleCandidate> links = titleCandidateRepository.findByCandidate(candidate);
            if (links.isEmpty()) {
                existing.getTitles().add(existing.getCategory() == null ? "General" : existing.getCategory());
                continue;
            }

            for (TitleCandidate link : links) {
                existing.getTitles().add(link.getTitle().getName());
                existing.setTitleCandidateId(existing.getTitleCandidateId() == null ? link.getId() : existing.getTitleCandidateId());
                Integer linkVotes = link.getVotes();
                Integer existingVotes = existing.getVotes();
                if (existingVotes == null) {
                    existing.setVotes(linkVotes);
                } else {
                    int currentLinkVotes = linkVotes != null ? linkVotes : 0;
                    existing.setVotes(Math.max(existingVotes, currentLinkVotes));
                }
            }
        }

        return new ArrayList<>(candidateMap.values());
    }

    @GetMapping("/candidates/{id}/images")
    public ResponseEntity<?> getCandidateImages(@PathVariable Long id) {
        Candidate candidate = candidateRepository.findById(id).orElse(null);
        if (candidate == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(candidateImageRepository.findAllByCandidateOrderByDisplayOrderAscIdAsc(candidate).stream()
            .map(image -> image.getImagePath()).toList());
    }

    @PostMapping("/candidates/{id}/images")
    @Transactional
    public ResponseEntity<?> addCandidateImage(@PathVariable Long id, @RequestBody Map<String, String> payload) {
        Candidate candidate = candidateRepository.findByIdForUpdate(id).orElse(null);
        String image = payload == null ? null : payload.get("image");
        if (candidate == null) return ResponseEntity.notFound().build();
        if (image == null || image.isBlank()) return ResponseEntity.badRequest().body("An image is required.");
        CandidateImage record = new CandidateImage();
        record.setCandidate(candidate);
        record.setImagePath(saveCandidateImageIfNeeded(image));
        var gallery = candidateImageRepository.findAllByCandidateOrderByDisplayOrderAscIdAsc(candidate);
        record.setDisplayOrder(gallery.isEmpty() ? 0 : gallery.getLast().getDisplayOrder() + 1);
        return ResponseEntity.status(HttpStatus.CREATED).body(candidateImageRepository.save(record).getImagePath());
    }

    @DeleteMapping("/candidates/{candidateId}/images/{imageId}")
    @Transactional
    public ResponseEntity<?> deleteCandidateImage(@PathVariable Long candidateId, @PathVariable Long imageId) {
        if (candidateRepository.findByIdForUpdate(candidateId).isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        CandidateImage record = candidateImageRepository.findById(imageId).orElse(null);
        if (record == null || record.getCandidate().getId() == null || !record.getCandidate().getId().equals(candidateId)) {
            return ResponseEntity.notFound().build();
        }
        candidateImageRepository.delete(record);
        removeImageAfterCommit(record.getImagePath());
        return ResponseEntity.noContent().build();
    }

    private Candidate copyCandidate(Candidate source) {
        Candidate copy = new Candidate(source.getNo(), source.getName(), source.getGender(), source.getAge(),
            source.getMajor(), source.getTalent(), source.getBio(), source.getPhoto(), source.getVotes());
        copy.setId(source.getId());
        return copy;
    }

    @GetMapping({"/candidates_images/{filename}", "/api/candidates_images/{filename}"})
    public ResponseEntity<Resource> getCandidateImage(@PathVariable String filename) throws IOException {
        var image = imageStorageService.findImage(filename);
        if (image == null) {
            return ResponseEntity.notFound().build();
        }

        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(image.contentType()))
            .header("X-Content-Type-Options", "nosniff")
            .header(HttpHeaders.CACHE_CONTROL, "max-age=3600")
            .body(new org.springframework.core.io.FileSystemResource(image.path()));
    }

    @PostMapping(value = "/candidates", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ResponseEntity<?> createCandidateWithPhotos(@RequestPart("candidate") Candidate candidate,
            @RequestPart(value = "photo", required = false) MultipartFile photo,
            @RequestPart(value = "gallery", required = false) GalleryEdit gallery,
            @RequestPart(value = "galleryFiles", required = false) List<MultipartFile> files) {
        return createCandidate(candidate, new CandidateUploads(photo, gallery, files));
    }

    @PostMapping(value = "/candidates", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ResponseEntity<?> createCandidate(@RequestBody Candidate candidate) {
        return createCandidate(candidate, null);
    }

    private ResponseEntity<?> createCandidate(Candidate candidate, CandidateUploads uploads) {
        if (candidate.getName() == null || candidate.getName().isBlank()) {
            return ResponseEntity.badRequest().body("Candidate name is required.");
        }

        String gender = candidate.getGender();
        List<String> categories = normalizeCategories(candidate.getCategories());
        if (categories.isEmpty()) {
            categories = getCategoriesForGender(gender);
        }
        if (categories.isEmpty()) {
            return ResponseEntity.badRequest().body("Gender must be Male or Female, or at least one category must be selected.");
        }

        if (titleRepository != null && (candidate.getNo() == null || candidate.getNo() < 1)) {
            return ResponseEntity.badRequest().body("Candidate number must be a positive number.");
        }
        if (titleRepository != null
                && candidateRepository.existsByNoAndGenderIgnoreCase(candidate.getNo(), gender)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(
                "Candidate number " + candidate.getNo() + " already exists for " + gender + " candidates."
            );
        }

        if (titleTableService != null) {
            return createPhysicalTableCandidate(candidate, categories, uploads);
        }
        if (titleRepository != null) {
            return createLinkedCandidate(candidate, categories, uploads);
        }

        String storedPhoto = resolvePhoto(candidate, uploads);

        List<Candidate> savedCandidates = new ArrayList<>();
        for (String category : categories) {
            Candidate categoryCandidate = new Candidate();
            categoryCandidate.setNo(candidate.getNo());
            categoryCandidate.setName(candidate.getName());
            categoryCandidate.setGender(gender);
            categoryCandidate.setCategory(category);
            categoryCandidate.setAge(candidate.getAge());
            categoryCandidate.setMajor(candidate.getMajor());
            categoryCandidate.setTalent(candidate.getTalent());
            categoryCandidate.setBio(candidate.getBio());
            categoryCandidate.setPhoto(storedPhoto);
            Integer candidateVotes = candidate.getVotes();
            categoryCandidate.setVotes(candidateVotes == null ? 0 : candidateVotes);
            savedCandidates.add(candidateRepository.save(categoryCandidate));
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(savedCandidates);
    }

    private ResponseEntity<?> createPhysicalTableCandidate(Candidate candidate, List<String> categories, CandidateUploads uploads) {
        List<Title> selectedTitles = new ArrayList<>();
        Set<String> seenCategories = new HashSet<>();
        for (String categoryName : categories) {
            if (!seenCategories.add(categoryName.toLowerCase(Locale.ROOT))) continue;
            Title title = titleRepository.findByNameIgnoreCase(categoryName).orElseGet(() -> {
                Title newTitle = new Title();
                newTitle.setName(categoryName);
                newTitle.setGender(candidate.getGender());
                titleTableService.createTable(newTitle);
                return newTitle;
            });
            if (title.getGender() != null && title.getGender().equalsIgnoreCase(candidate.getGender())) {
                selectedTitles.add(title);
            }
        }
        if (selectedTitles.isEmpty()) {
            return ResponseEntity.badRequest().body("Select at least one title for the candidate's division.");
        }

        // Provision the tables before the write begins so MySQL can see them in its transaction snapshot.
        if (candidateCreationTransaction == null) return savePhysicalTableCandidate(candidate, selectedTitles, uploads);
        return candidateCreationTransaction.execute(status -> savePhysicalTableCandidate(candidate, selectedTitles, uploads));
    }

    private ResponseEntity<?> savePhysicalTableCandidate(Candidate candidate, List<Title> selectedTitles, CandidateUploads uploads) {
        String storedPhoto = resolvePhoto(candidate, uploads);
        Candidate newCandidate = new Candidate();
        newCandidate.setNo(candidate.getNo());
        newCandidate.setName(candidate.getName());
        newCandidate.setGender(candidate.getGender());
        newCandidate.setAge(candidate.getAge());
        newCandidate.setMajor(candidate.getMajor());
        newCandidate.setTalent(candidate.getTalent());
        newCandidate.setBio(candidate.getBio());
        newCandidate.setPhoto(storedPhoto);
        Candidate savedCandidate = candidateRepository.save(newCandidate);
        applyGalleryEdit(savedCandidate, uploads);
        for (Title title : selectedTitles) {
            Title savedTitle = title.getId() == null ? titleRepository.save(title) : title;
            titleTableService.addCandidate(savedTitle, savedCandidate);
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(getPhysicalTableLinks(savedCandidate));
    }

    private List<Candidate> getPhysicalTableLinks(Candidate candidate) {
        List<Candidate> response = new ArrayList<>();
        for (Title title : titleRepository.findAll()) {
            if (title.getGender() != null && !title.getGender().equalsIgnoreCase(candidate.getGender())) {
                continue;
            }
            for (var row : titleTableService.rows(title)) {
                if (((Number) row.get("candidate_id")).longValue() != candidate.getId()) continue;
                Candidate copy = copyCandidate(candidate);
                copy.setCategory(title.getName());
                copy.setTitleName(title.getName());
                Number candidateNo = (Number) row.get("no");
                Number candidateVotes = (Number) row.get("votes");
                copy.setNo(candidateNo == null ? null : candidateNo.intValue());
                copy.setVotes(candidateVotes == null ? 0 : candidateVotes.intValue());
                response.add(copy);
            }
        }
        return response;
    }

    private ResponseEntity<?> createLinkedCandidate(Candidate candidate, List<String> categories, CandidateUploads uploads) {
        String storedPhoto = resolvePhoto(candidate, uploads);
        Candidate savedCandidate = new Candidate();
        savedCandidate.setNo(candidate.getNo());
        savedCandidate.setName(candidate.getName());
        savedCandidate.setGender(candidate.getGender());
        savedCandidate.setAge(candidate.getAge());
        savedCandidate.setMajor(candidate.getMajor());
        savedCandidate.setTalent(candidate.getTalent());
        savedCandidate.setBio(candidate.getBio());
        savedCandidate.setPhoto(storedPhoto);
        savedCandidate = candidateRepository.save(savedCandidate);
        applyGalleryEdit(savedCandidate, uploads);

        List<Candidate> response = new ArrayList<>();
        for (String category : categories) {
            Title title = titleRepository.findByNameIgnoreCase(category).orElse(null);
            if (title == null) {
                continue;
            }
            TitleCandidate link = new TitleCandidate();
            link.setCandidate(savedCandidate);
            link.setTitle(title);
            link.setNo(candidate.getNo());
            link.setVotes(0);
            titleCandidateRepository.save(link);
            Candidate copy = copyCandidate(savedCandidate);
            copy.setCategory(title.getName());
            copy.setVotes(0);
            copy.setTitleCandidateId(link.getId());
            response.add(copy);
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PutMapping(value = "/candidates/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ResponseEntity<?> updateCandidateWithPhotos(@PathVariable Long id, @RequestPart("candidate") Candidate candidate,
            @RequestPart(value = "photo", required = false) MultipartFile photo,
            @RequestPart(value = "gallery", required = false) GalleryEdit gallery,
            @RequestPart(value = "galleryFiles", required = false) List<MultipartFile> files) {
        return updateCandidate(id, candidate, new CandidateUploads(photo, gallery, files));
    }

    @PutMapping(value = "/candidates/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ResponseEntity<?> updateCandidate(@PathVariable Long id, @RequestBody Candidate candidate) {
        return updateCandidate(id, candidate, null);
    }

    private ResponseEntity<?> updateCandidate(Long id, Candidate candidate, CandidateUploads uploads) {
        if (titleRepository != null && (candidate.getNo() == null || candidate.getNo() < 1)) {
            return ResponseEntity.badRequest().body("Candidate number must be a positive number.");
        }
        if (titleRepository != null
                && candidateRepository.existsByNoAndGenderIgnoreCaseAndIdNot(
                    candidate.getNo(), candidate.getGender(), id)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(
                "Candidate number " + candidate.getNo() + " already exists for "
                    + candidate.getGender() + " candidates."
            );
        }
        if (titleTableService != null) {
            return updatePhysicalTableCandidate(id, candidate, uploads);
        }
        if (titleRepository != null) {
            return updateLinkedCandidate(id, candidate, uploads);
        }
        return candidateRepository.findById(id)
            .map(existingCandidate -> {
                List<Candidate> relatedCandidates = candidateRepository.findByNameAndNoAndGender(
                    existingCandidate.getName(),
                    existingCandidate.getNo(),
                    existingCandidate.getGender()
                );

                if (relatedCandidates.isEmpty()) {
                    relatedCandidates = List.of(existingCandidate);
                }

                String incomingPhoto = candidate.getPhoto();
                String storedPhoto = saveCandidateImageIfNeeded(incomingPhoto);
                if (storedPhoto != null && !storedPhoto.equals(existingCandidate.getPhoto()) && existingCandidate.getPhoto() != null 
                        && !existingCandidate.getPhoto().startsWith("http") && existingCandidate.getPhoto().contains("candidates_images/")) {
                    imageStorageService.deleteImage(existingCandidate.getPhoto());
                }

                for (Candidate relatedCandidate : relatedCandidates) {
                    relatedCandidate.setNo(candidate.getNo());
                    relatedCandidate.setName(candidate.getName());
                    relatedCandidate.setGender(candidate.getGender());
                    relatedCandidate.setAge(candidate.getAge());
                    relatedCandidate.setMajor(candidate.getMajor());
                    relatedCandidate.setTalent(candidate.getTalent());
                    relatedCandidate.setBio(candidate.getBio());
                    relatedCandidate.setPhoto(storedPhoto != null ? storedPhoto : relatedCandidate.getPhoto());
                    if (candidate.getVotes() != null) {
                        relatedCandidate.setVotes(candidate.getVotes());
                    }
                }

                candidateRepository.saveAll(relatedCandidates);
                return ResponseEntity.ok(relatedCandidates);
            })
            .orElse(ResponseEntity.notFound().build());
    }

    private ResponseEntity<?> updatePhysicalTableCandidate(Long id, Candidate candidate, CandidateUploads uploads) {
        return candidateRepository.findByIdForUpdate(id).map(existing -> {
            String oldPhoto = existing.getPhoto();
            String storedPhoto = resolvePhoto(candidate, uploads);
            if (candidate.getNo() != null && candidate.getNo() > 0) {
                existing.setNo(candidate.getNo());
            }
            existing.setName(candidate.getName());
            existing.setGender(candidate.getGender());
            existing.setAge(candidate.getAge());
            existing.setMajor(candidate.getMajor());
            existing.setTalent(candidate.getTalent());
            existing.setBio(candidate.getBio());
            if (candidate.getPhoto() != null || storedPhoto != null) existing.setPhoto(storedPhoto);
            candidateRepository.save(existing);
            applyGalleryEdit(existing, uploads);

            List<String> requestedCategories = normalizeCategories(candidate.getCategories());
            if (requestedCategories.isEmpty()) {
                requestedCategories = getCategoriesForGender(existing.getGender());
            }

            for (Title title : titleRepository.findAll()) {
                boolean genderMatches = title.getGender() != null && title.getGender().equalsIgnoreCase(existing.getGender());
                boolean categoryRequested = requestedCategories.stream().anyMatch(c -> c.equalsIgnoreCase(title.getName()));

                if (genderMatches && categoryRequested) {
                    titleTableService.addCandidate(title, existing);
                } else {
                    titleTableService.removeCandidate(title, id);
                }
            }

            if (!Objects.equals(oldPhoto, existing.getPhoto())) removeImageAfterCommit(oldPhoto);

            return ResponseEntity.ok(getPhysicalTableLinks(existing));
        }).orElse(ResponseEntity.notFound().build());
    }

    private ResponseEntity<?> updateLinkedCandidate(Long id, Candidate candidate, CandidateUploads uploads) {
        return candidateRepository.findByIdForUpdate(id).map(existing -> {
            String oldPhoto = existing.getPhoto();
            String storedPhoto = resolvePhoto(candidate, uploads);
            existing.setNo(candidate.getNo());
            existing.setName(candidate.getName());
            existing.setGender(candidate.getGender());
            existing.setAge(candidate.getAge());
            existing.setMajor(candidate.getMajor());
            existing.setTalent(candidate.getTalent());
            existing.setBio(candidate.getBio());
            if (candidate.getPhoto() != null || storedPhoto != null) existing.setPhoto(storedPhoto);
            candidateRepository.save(existing);
            applyGalleryEdit(existing, uploads);
            if (!Objects.equals(oldPhoto, existing.getPhoto())) removeImageAfterCommit(oldPhoto);
            return ResponseEntity.ok(getCandidateLinks(existing));
        }).orElse(ResponseEntity.notFound().build());
    }

    private List<Candidate> getCandidateLinks(Candidate candidate) {
        List<Candidate> response = new ArrayList<>();
        for (TitleCandidate link : titleCandidateRepository.findByCandidate(candidate)) {
            Candidate copy = copyCandidate(candidate);
            copy.setCategory(link.getTitle().getName());
            copy.setVotes(link.getVotes());
            copy.setNo(link.getNo());
            copy.setTitleCandidateId(link.getId());
            response.add(copy);
        }
        return response;
    }

    @DeleteMapping("/candidates/{id}")
    @Transactional
    public ResponseEntity<Void> deleteCandidate(@PathVariable Long id) {
        Candidate candidate = candidateRepository.findByIdForUpdate(id).orElse(null);
        if (candidate == null) {
            return ResponseEntity.notFound().build();
        }

        String candidatePhoto = candidate.getPhoto();

        if (candidateImageRepository != null) {
            List<CandidateImage> galleryRecords = candidateImageRepository
                .findAllByCandidateOrderByDisplayOrderAscIdAsc(candidate);
            for (CandidateImage galleryRecord : galleryRecords) {
                removeImageAfterCommit(galleryRecord.getImagePath());
            }
            candidateImageRepository.deleteAll(galleryRecords);
            candidateImageRepository.flush();
        }

        if (titleTableService != null) {
            for (Title title : titleRepository.findAll()) {
                titleTableService.removeCandidate(title, id);
            }
        } else if (titleRepository != null) {
            titleCandidateRepository.findByCandidate(candidate).forEach(titleCandidateRepository::delete);
        }

        candidateRepository.deleteById(id);
        candidateRepository.flush();

        removeImageAfterCommit(candidatePhoto);

        return ResponseEntity.noContent().build();
    }

    @PutMapping("/title-candidates/{id}/vote")
    @Transactional
    public ResponseEntity<?> voteForTitleCandidate(@PathVariable Long id) {
        if (titleCandidateRepository == null) {
            return ResponseEntity.notFound().build();
        }
        return titleCandidateRepository.findById(id).map(link -> {
            link.setVotes(link.getVotes() == null ? 1 : link.getVotes() + 1);
            titleCandidateRepository.save(link);
            return ResponseEntity.ok(link.getVotes());
        }).orElse(ResponseEntity.notFound().build());
    }

}
