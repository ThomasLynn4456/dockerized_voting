package com.voting.Gp3.service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

import org.springframework.stereotype.Service;

/** Bounded, disk-cached derivatives. Originals remain intact for the admin editor. */
@Service
public class HomeGalleryImageService {
    private final ImageStorageService images;
    private final Semaphore conversions = new Semaphore(2);
    public HomeGalleryImageService(ImageStorageService images) { this.images = images; }

    public Path thumbnail(String filename, int width) throws IOException, InterruptedException {
        if (!Set.of(480, 960, 1440).contains(width)
                || !filename.matches("[a-fA-F0-9-]{36}\\.[a-zA-Z0-9]+")) return null;
        var original = images.findImage(filename);
        if (original == null) return null;
        Path directory = original.path().getParent().resolve(".home-thumbnails");
        Path output = directory.resolve(filename + "." + width + ".jpg");
        if (Files.isRegularFile(output)) return output;
        if (!conversions.tryAcquire(2, TimeUnit.SECONDS)) throw new IOException("Photo conversion is busy");
        Path temporary = null;
        try {
            if (Files.isRegularFile(output)) return output;
            Files.createDirectories(directory);
            temporary = Files.createTempFile(directory, "render-", ".jpg");
            Process process = new ProcessBuilder("convert", "-limit", "memory", "128MiB",
                    "-limit", "map", "256MiB", "-limit", "disk", "512MiB", "-limit", "thread", "1",
                    original.path().toString() + "[0]", "-auto-orient", "-thumbnail", width + "x" + width + ">",
                    "-background", "white", "-alpha", "remove", "-strip", "-quality", "82", temporary.toString())
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.DISCARD).start();
            try {
                if (!process.waitFor(25, TimeUnit.SECONDS) || process.exitValue() != 0 || Files.size(temporary) == 0)
                    throw new IOException("Could not prepare photo");
            } finally { if (process.isAlive()) process.destroyForcibly(); }
            Files.move(temporary, output, StandardCopyOption.REPLACE_EXISTING);
            return output;
        } finally {
            try { if (temporary != null) Files.deleteIfExists(temporary); }
            finally { conversions.release(); }
        }
    }
}
