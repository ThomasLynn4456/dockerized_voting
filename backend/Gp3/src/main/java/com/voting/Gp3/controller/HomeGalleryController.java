package com.voting.Gp3.controller;

import java.io.IOException;
import java.util.List;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.core.io.Resource;
import org.springframework.core.io.FileSystemResource;
import com.voting.Gp3.service.HomeGalleryImageService;
import java.time.Duration;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.voting.Gp3.entity.HomeGalleryPhoto;
import com.voting.Gp3.service.HomeGalleryService;
import com.voting.Gp3.service.HomeGalleryService.GalleryChangedException;
import com.voting.Gp3.service.ImageStorageService.InvalidImageException;

@RestController
@RequestMapping("/api/home/gallery")
public class HomeGalleryController {
    private final HomeGalleryService gallery;

    private final HomeGalleryImageService images;

    public HomeGalleryController(HomeGalleryService gallery, HomeGalleryImageService images) {
        this.gallery = gallery;
        this.images = images;
    }

    @GetMapping("/image/{filename}")
    public ResponseEntity<Resource> photo(@PathVariable String filename, @RequestParam(defaultValue = "960") int width) {
        // Convert only published gallery photos, never arbitrary paths or remote URLs.
        if (gallery.getPhotos().stream().noneMatch(photo -> ("/api/candidates_images/" + filename).equals(photo.src())))
            return ResponseEntity.notFound().build();
        try {
            var path = images.thumbnail(filename, width);
            if (path == null) return ResponseEntity.notFound().build();
            return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG)
                    .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic().immutable())
                    .header("X-Content-Type-Options", "nosniff").body(new FileSystemResource(path));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).header("Retry-After", "3").build();
        } catch (IOException ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).header("Retry-After", "3").build();
        }
    }

    @GetMapping
    public ResponseEntity<List<HomeGalleryPhoto>> getPhotos() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(gallery.getPhotos());
    }

    @PutMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> publish(@RequestPart("gallery") GalleryDraft draft,
            @RequestPart(value = "photos", required = false) List<MultipartFile> files) throws IOException {
        try {
            return ResponseEntity.ok(gallery.publish(draft.original(), draft.photos(), files == null ? List.of() : files));
        } catch (GalleryChangedException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Someone published a newer gallery. Reopen this panel to load it."));
        } catch (InvalidImageException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        }
    }

    public record GalleryDraft(List<HomeGalleryPhoto> original, List<HomeGalleryPhoto> photos) {}
}
