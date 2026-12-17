package com.voting.Gp3;

import static org.junit.jupiter.api.Assertions.*;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import com.voting.Gp3.service.HomeGalleryImageService;
import com.voting.Gp3.service.ImageStorageService;

class HomeGalleryImageServiceTest {
    @TempDir Path directory;
    private static final String FILE = "12345678-1234-1234-1234-123456789abc.png";

    @Test void createsBoundedCachedPortraitDerivativesAndRemovesThemWithOriginal() throws Exception {
        var original = new BufferedImage(1200, 2400, BufferedImage.TYPE_INT_RGB);
        ImageIO.write(original, "png", directory.resolve(FILE).toFile());
        var storage = new ImageStorageService(directory);
        var service = new HomeGalleryImageService(storage);
        var derivative = service.thumbnail(FILE, 480);
        var image = ImageIO.read(derivative.toFile());
        assertEquals(240, image.getWidth());
        assertEquals(480, image.getHeight());
        assertEquals(2400, ImageIO.read(directory.resolve(FILE).toFile()).getHeight());
        var timestamp = Files.getLastModifiedTime(derivative);
        assertEquals(derivative, service.thumbnail(FILE, 480));
        assertEquals(timestamp, Files.getLastModifiedTime(derivative));
        storage.deleteImage("/api/candidates_images/" + FILE);
        assertFalse(Files.exists(derivative));
    }

    @Test void rejectsUnsupportedSizesMissingImagesAndPaths() throws Exception {
        var service = new HomeGalleryImageService(new ImageStorageService(directory));
        assertNull(service.thumbnail(FILE, 500));
        assertNull(service.thumbnail(FILE, 480));
        assertNull(service.thumbnail("../" + FILE, 480));
        assertNull(service.thumbnail("https://example.com/image.jpg", 480));
        Files.writeString(directory.resolve(FILE), "<svg></svg>");
        assertNull(service.thumbnail(FILE, 480));
    }
}
