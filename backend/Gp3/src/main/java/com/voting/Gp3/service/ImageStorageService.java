package com.voting.Gp3.service;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class ImageStorageService {

    private static final int IMAGE_HEADER_BYTES = 128;
    private static final String SUPPORTED_PHOTOS = "Use a JPEG, PNG, GIF, BMP, WebP, AVIF, HEIC, or HEIF photo.";

    private final Path imageStorageDirectory;

    @Autowired
    public ImageStorageService(
            @Value("${app.candidate-images.directory:../../candidates_images}") String imageStorageDirectory) {
        this(findCandidateImagesDirectory(imageStorageDirectory));
    }

    private static Path findCandidateImagesDirectory(String configured) {
        Path configuredPath = Path.of(configured);
        if (configuredPath.isAbsolute()) {
            return configuredPath;
        }

        // Try configured relative path, or candidates_images in current dir, or ../candidates_images
        Path[] candidates = new Path[] {
            configuredPath,
            Path.of("candidates_images"),
            Path.of("../candidates_images"),
            Path.of("../../candidates_images"),
            Path.of("backend/Gp3/candidates_images")
        };

        for (Path p : candidates) {
            if (Files.exists(p) && Files.isDirectory(p)) {
                return p;
            }
        }
        return configuredPath;
    }

    public ImageStorageService(Path imageStorageDirectory) {
        this.imageStorageDirectory = imageStorageDirectory.toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.imageStorageDirectory);
        } catch (IOException e) {
            throw new IllegalStateException("Unable to initialize image storage directory", e);
        }
    }

    public StoredImage findImage(String filename) throws IOException {
        Path path = imageStorageDirectory.resolve(filename).normalize();
        ImageFormat format = ImageFormat.fromFilename(filename);
        if (format == null || !path.startsWith(imageStorageDirectory) || !Files.isRegularFile(path)) {
            return null;
        }
        try (var input = Files.newInputStream(path)) {
            return format.matches(input.readNBytes(IMAGE_HEADER_BYTES)) ? new StoredImage(path, format.mimeType) : null;
        }
    }

    public String storeImageFromDataUrl(String dataUrl) {
        if (dataUrl == null || dataUrl.isBlank()) {
            return dataUrl;
        }

        String value = dataUrl.strip();
        if (!value.regionMatches(true, 0, "data:", 0, 5)) {
            rejectSvgReference(value);
            return dataUrl;
        }

        int separator = value.indexOf(',');
        String metadata = separator < 0 ? "" : value.substring(5, separator).toLowerCase(Locale.ROOT);
        int parameters = metadata.indexOf(';');
        ImageFormat format = parameters < 0 ? null : ImageFormat.fromMimeType(metadata.substring(0, parameters));
        if (format == null || !metadata.endsWith(";base64")) {
            throw new InvalidImageException("SVG and other unsupported files cannot be uploaded. " + SUPPORTED_PHOTOS);
        }

        byte[] decodedBytes;
        try {
            decodedBytes = Base64.getDecoder().decode(value.substring(separator + 1));
        } catch (IllegalArgumentException e) {
            throw new InvalidImageException("The photo could not be read. " + SUPPORTED_PHOTOS);
        }
        if (!format.matches(decodedBytes)) {
            throw new InvalidImageException("The photo contents do not match its file type. " + SUPPORTED_PHOTOS);
        }
        String uniqueFileName = UUID.randomUUID() + "." + format.extension;
        Path targetPath = imageStorageDirectory.resolve(uniqueFileName);

        try {
            Files.write(targetPath, decodedBytes);
            return "candidates_images/" + uniqueFileName;
        } catch (IOException e) {
            throw new IllegalStateException("Failed to save image file", e);
        }
    }

    private static void rejectSvgReference(String value) {
        String path;
        try {
            path = URI.create(value).getPath();
        } catch (IllegalArgumentException ex) {
            path = value.split("[?#]", 2)[0];
        }
        if (path != null && path.toLowerCase(Locale.ROOT).matches(".*\\.svgz?$")) {
            throw new InvalidImageException("SVG photos are not supported. " + SUPPORTED_PHOTOS);
        }
    }

    public record StoredImage(Path path, String contentType) {}

    public static class InvalidImageException extends IllegalArgumentException {
        public InvalidImageException(String message) {
            super(message);
        }
    }

    private enum ImageFormat {
        JPEG("image/jpeg", "jpg"),
        PNG("image/png", "png"),
        GIF("image/gif", "gif"),
        BMP("image/bmp", "bmp"),
        WEBP("image/webp", "webp"),
        AVIF("image/avif", "avif"),
        HEIC("image/heic", "heic"),
        HEIF("image/heif", "heif");

        private final String mimeType;
        private final String extension;

        ImageFormat(String mimeType, String extension) {
            this.mimeType = mimeType;
            this.extension = extension;
        }

        private static ImageFormat fromMimeType(String mimeType) {
            if (mimeType.equals("image/jpg")) return JPEG;
            return Arrays.stream(values()).filter(format -> format.mimeType.equals(mimeType)).findFirst().orElse(null);
        }

        private static ImageFormat fromFilename(String filename) {
            int dot = filename.lastIndexOf('.');
            if (dot < 0) return null;
            String suffix = filename.substring(dot + 1).toLowerCase(Locale.ROOT);
            if (suffix.equals("jpeg")) return JPEG;
            return Arrays.stream(values()).filter(format -> format.extension.equals(suffix)).findFirst().orElse(null);
        }

        private boolean matches(byte[] bytes) {
            String header = new String(bytes, 0, Math.min(bytes.length, IMAGE_HEADER_BYTES), StandardCharsets.ISO_8859_1);
            return switch (this) {
                case JPEG -> header.startsWith("\u00ff\u00d8\u00ff");
                case PNG -> header.startsWith("\u0089PNG\r\n\u001a\n");
                case GIF -> header.startsWith("GIF87a") || header.startsWith("GIF89a");
                case BMP -> header.startsWith("BM");
                case WEBP -> header.startsWith("RIFF") && header.startsWith("WEBP", 8);
                case AVIF -> hasFileTypeBrand(header, "avif", "avis");
                case HEIC, HEIF -> hasFileTypeBrand(header, "heic", "heix", "hevc", "hevx", "mif1", "msf1");
            };
        }

        private static boolean hasFileTypeBrand(String header, String... brands) {
            if (header.length() < 16 || !header.startsWith("ftyp", 4)) return false;
            int boxLength = (header.charAt(0) << 24) | (header.charAt(1) << 16)
                    | (header.charAt(2) << 8) | header.charAt(3);
            int end = Math.min(boxLength, header.length());
            if (end < 16) return false;
            // Test the major brand at offset 8, then the compatible brands after the version.
            for (String brand : brands) {
                if (header.startsWith(brand, 8)) return true;
                for (int offset = 16; offset + 4 <= end; offset += 4) {
                    if (header.startsWith(brand, offset)) return true;
                }
            }
            return false;
        }
    }

    public void deleteImage(String imagePath) {
        if (imagePath == null || imagePath.isBlank() || imagePath.startsWith("http") || imagePath.startsWith("data:")) {
            return;
        }

        String normalizedPath = imagePath.trim().replace('\\', '/');
        String relativePath = normalizedPath
            .replaceFirst("^https?://[^/]+/", "")
            .replaceFirst("^/?(?:api/)?candidates_images/", "");
        Path filePath = imageStorageDirectory.resolve(relativePath).normalize();

        try {
            if (filePath.startsWith(imageStorageDirectory)) {
                Files.deleteIfExists(filePath);
            }
        } catch (IOException e) {
            throw new IllegalStateException("Failed to delete image file", e);
        }
    }
}
