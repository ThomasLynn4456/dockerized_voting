package com.voting.Gp3.controller;

import java.io.IOException;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.voting.Gp3.entity.ElectionSetting;
import com.voting.Gp3.service.ElectionSettingService;
import com.voting.Gp3.service.ImageStorageService;
import com.voting.Gp3.service.ImageStorageService.InvalidImageException;

@RestController
@RequestMapping("/api/welcome")
public class WelcomeController {
    private static final String DEFAULT_INTRO = "Choose your King, Queen, and other title winners.";

    private final ElectionSettingService settings;
    private final ImageStorageService images;

    public WelcomeController(ElectionSettingService settings, ImageStorageService images) {
        this.settings = settings;
        this.images = images;
    }

    @GetMapping
    public ResponseEntity<WelcomeContent> getWelcome() {
        return content(settings.getSetting());
    }

    @PutMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> publish(@RequestParam String intro,
            @RequestParam(required = false) MultipartFile image,
            @RequestParam(defaultValue = "false") boolean resetImage) throws IOException {
        String text = intro.strip();
        if (text.length() > 240) {
            return badRequest("Keep the introduction to 240 characters or fewer.");
        }
        String imagePath = null;
        if (image != null) {
            if (resetImage) {
                return badRequest("Choose a new photo or restore the default photo.");
            }
            try {
                imagePath = images.storeWebImage(image);
            } catch (InvalidImageException ex) {
                return badRequest(ex.getMessage());
            }
        }
        ElectionSettingService.WelcomeUpdate update;
        try {
            update = settings.updateWelcome(text, resetImage || image != null, imagePath);
        } catch (RuntimeException ex) {
            images.deleteUnusedImage(imagePath);
            throw ex;
        }
        images.deleteUnusedImage(update.previousImage());
        return content(update.setting());
    }

    private ResponseEntity<WelcomeContent> content(ElectionSetting setting) {
        String intro = setting.getWelcomeIntro() == null ? DEFAULT_INTRO : setting.getWelcomeIntro();
        String imageUrl = setting.getWelcomeImage() == null ? null : "/api/" + setting.getWelcomeImage();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new WelcomeContent(intro, imageUrl));
    }

    private ResponseEntity<Map<String, String>> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("message", message));
    }

    public record WelcomeContent(String intro, String imageUrl) {}
}
