package com.voting.Gp3.service;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashSet;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import com.voting.Gp3.entity.HomeGalleryPhoto;
import com.voting.Gp3.repository.ElectionSettingRepository;
import com.voting.Gp3.service.ImageStorageService.InvalidImageException;

@Service
public class HomeGalleryService {
    public static final int ALT_LENGTH = 180;

    private final ElectionSettingRepository settings;
    private final ImageStorageService images;

    public HomeGalleryService(ElectionSettingRepository settings, ImageStorageService images) {
        this.settings = settings;
        this.images = images;
    }

    @Transactional(readOnly = true)
    public List<HomeGalleryPhoto> getPhotos() {
        return settings.findFirstByOrderByIdAsc().orElseThrow().getHomeGallery();
    }

    @Transactional(rollbackFor = IOException.class)
    public List<HomeGalleryPhoto> publish(List<HomeGalleryPhoto> original, List<HomeGalleryPhoto> draft,
            List<MultipartFile> uploads) throws IOException {
        if (original == null || draft == null || draft.stream().anyMatch(photo -> photo == null
                || (photo.alt() != null && photo.alt().strip().length() > ALT_LENGTH))) {
            throw new InvalidImageException("Include the photo order and keep descriptions to 180 characters.");
        }
        if (draft.stream().filter(photo -> photo.src() == null).count() != uploads.size()) {
            throw new InvalidImageException("The uploaded photos do not match the gallery order.");
        }

        var setting = settings.findTopByOrderByIdAsc().orElseThrow();
        List<HomeGalleryPhoto> previous = setting.getHomeGallery();
        if (!previous.equals(original)) throw new GalleryChangedException();

        var removed = new LinkedHashSet<String>();
        previous.forEach(photo -> removed.add(photo.src()));
        List<String> staged = new ArrayList<>();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_COMMITTED) removed.forEach(images::deleteUnusedImage);
                else staged.forEach(images::deleteUnusedImage);
            }
        });

        int fileIndex = 0;
        List<HomeGalleryPhoto> next = new ArrayList<>();
        for (HomeGalleryPhoto photo : draft) {
            String src = photo.src();
            if (src == null) {
                src = "/api/" + images.storeRasterImage(uploads.get(fileIndex++));
                staged.add(src);
            } else if (!removed.remove(src)) {
                throw new InvalidImageException("A selected photo is missing from the published gallery.");
            }
            next.add(new HomeGalleryPhoto(src, photo.alt() == null ? "" : photo.alt().strip()));
        }
        setting.setHomeGallery(next);
        return next;
    }

    public static class GalleryChangedException extends RuntimeException {}
}
