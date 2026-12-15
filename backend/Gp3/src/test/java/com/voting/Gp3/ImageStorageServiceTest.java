package com.voting.Gp3;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.voting.Gp3.controller.CandidateController;
import com.voting.Gp3.repository.CandidateRepository;
import com.voting.Gp3.service.ImageStorageService;

class ImageStorageServiceTest {
    private static final String SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1\" height=\"1\"/>";
    private static final String PNG_DATA = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=";
    @TempDir Path tempDirectory;

    @Test
    void storeImageFromDataUrl_savesFileToFolderAndReturnsRelativePath() throws Exception {
        ImageStorageService service = new ImageStorageService(tempDirectory);

        String dataUrl = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxAQEBUQEBAVFhUVFRUVFRUVFRUVFRUYFRUYFRUYHSggGBolHRUVITEhJSkrLi4uFx8zODMsNygtLisBCgoKBQUFDgUFDisZExkrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrK//Z";

        String savedPath = service.storeImageFromDataUrl(dataUrl);

        assertThat(savedPath).startsWith("candidates_images/");
        assertThat(Files.exists(tempDirectory.resolve(savedPath.substring("candidates_images/".length())))).isTrue();
    }

    @Test
    void rejectsSvgUploadsAndMislabeledImagesBeforeSaving() throws Exception {
        ImageStorageService service = new ImageStorageService(tempDirectory);
        CandidateRepository candidates = mock(CandidateRepository.class);
        var mvc = MockMvcBuilders.standaloneSetup(new CandidateController(candidates, service)).build();
        String encodedSvg = Base64.getEncoder().encodeToString(SVG.getBytes(StandardCharsets.UTF_8));
        for (String type : new String[] {"image/svg+xml", "image/png"}) {
            mvc.perform(post("/api/candidates").contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {"name":"Test","gender":"Male","photo":"data:%s;base64,%s"}
                        """.formatted(type, encodedSvg)))
                    .andExpect(status().isBadRequest());
        }
        assertThatThrownBy(() -> service.storeImageFromDataUrl("/candidates_images/logo.SVG?rev=1"))
                .isInstanceOf(ImageStorageService.InvalidImageException.class);
        verifyNoInteractions(candidates);
        assertThat(tempDirectory).isEmptyDirectory();
    }

    @Test
    void servesRasterPhotosAndRejectsExistingSvgFilesOnBothImageRoutes() throws Exception {
        ImageStorageService service = new ImageStorageService(tempDirectory);
        var mvc = MockMvcBuilders.standaloneSetup(new CandidateController(mock(CandidateRepository.class), service)).build();
        String stored = service.storeImageFromDataUrl("data:image/png;base64," + PNG_DATA);
        Files.writeString(tempDirectory.resolve("old.svg"), SVG);
        Files.writeString(tempDirectory.resolve("mislabeled.png"), SVG);

        for (String prefix : new String[] {"/api/", "/api/api/"}) {
            mvc.perform(get(prefix + stored)).andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.IMAGE_PNG))
                    .andExpect(header().string("X-Content-Type-Options", "nosniff"));
            mvc.perform(get(prefix + "candidates_images/old.svg")).andExpect(status().isNotFound());
            mvc.perform(get(prefix + "candidates_images/mislabeled.png")).andExpect(status().isNotFound());
        }
    }
}
