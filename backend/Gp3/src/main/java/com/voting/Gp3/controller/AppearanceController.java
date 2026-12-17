package com.voting.Gp3.controller;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.voting.Gp3.entity.BallotHeaderSettings;
import com.voting.Gp3.service.ElectionSettingService;
import com.voting.Gp3.service.ImageStorageService;
import com.voting.Gp3.service.ImageStorageService.InvalidImageException;

import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/titles/appearance")
public class AppearanceController {
    private static final String MATCH_BALLOT = "match-ballot";
    private static final Set<String> HEADER_LAYOUTS = Set.of("side-by-side", "centered");
    private static final Set<String> HEADER_FONTS = Set.of("bricolage", "inter", "serif", "trebuchet", "arial",
            "dm-sans", "plus-jakarta", "space-grotesk", "playfair");

    private final ElectionSettingService settings;
    private final ImageStorageService images;
    private final ThemeRegistry registry;
    private final DecorationRegistry decorations;

    public AppearanceController(ElectionSettingService settings, ImageStorageService images, ObjectMapper mapper) throws IOException {
        this.settings = settings;
        this.images = images;
        try (var file = new ClassPathResource("ballot-themes.json").getInputStream()) {
            this.registry = mapper.readValue(file, ThemeRegistry.class);
        }
        try (var file = new ClassPathResource("home-decorations.json").getInputStream()) {
            this.decorations = mapper.readValue(file, DecorationRegistry.class);
        }
    }

    @GetMapping
    public ResponseEntity<Appearance> getAppearance() {
        var setting = settings.getSetting();
        String themeId = setting.getBallotThemeId();
        String colorId = setting.getNavbarColorId();
        String decorationId = setting.getHomeDecorationId();
        BallotHeaderSettings header = setting.getBallotHeader();
        String logoUrl = header.logoPath() == null ? null : "/api/" + header.logoPath();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new Appearance(supportsTheme(themeId) ? themeId : registry.defaultThemeId(), registry.themes(),
                        supportsNavbarColor(colorId) ? colorId : MATCH_BALLOT, registry.navbarColors(),
                        new BallotHeader(header.title(), header.layout(), header.font(), header.fontSize(), logoUrl),
                        supportsDecoration(decorationId) ? decorationId : decorations.defaultDecorationId()));
    }

    @PutMapping
    public ResponseEntity<?> publishTheme(@RequestBody PublishTheme payload) {
        if (!supportsTheme(payload.themeId())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Choose a supported ballot theme."));
        }
        String colorId = payload.navbarColorId();
        if (colorId == null) {
            settings.updateBallotTheme(payload.themeId());
        } else if (isNavbarOption(colorId)) {
            settings.updateBallotThemeAndNavbar(payload.themeId(), storedNavbarColor(colorId));
        } else {
            return invalidNavbarColor();
        }
        return getAppearance();
    }

    @PutMapping("/navbar")
    public ResponseEntity<?> publishNavbarColor(@RequestBody PublishNavbarColor payload) {
        String id = payload.colorId();
        if (!isNavbarOption(id)) {
            return invalidNavbarColor();
        }
        settings.updateNavbarColor(storedNavbarColor(id));
        return getAppearance();
    }

    @PutMapping("/home-decoration")
    public ResponseEntity<?> saveHomeDecoration(@RequestBody PublishHomeDecoration payload) {
        if (!supportsDecoration(payload.decorationId())) {
            return badRequest("Choose a supported homepage decoration.");
        }
        settings.updateHomeDecoration(payload.decorationId());
        return getAppearance();
    }

    @PutMapping(value = "/header", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> publishHeader(@RequestParam String title, @RequestParam String layout,
            @RequestParam String font, @RequestParam int fontSize, @RequestParam(required = false) MultipartFile logo,
            @RequestParam(defaultValue = "false") boolean removeLogo) throws IOException {
        String text = title.strip();
        if (text.isEmpty() || text.length() > 100) {
            return badRequest("Enter a ballot title between 1 and 100 characters.");
        }
        if (!HEADER_LAYOUTS.contains(layout) || !HEADER_FONTS.contains(font) || fontSize < 24 || fontSize > 56) {
            return badRequest("Choose a supported ballot layout, font, and title size.");
        }
        if (logo != null && removeLogo) {
            return badRequest("Choose a replacement logo or remove the current logo.");
        }

        String logoPath = null;
        if (logo != null) {
            try {
                logoPath = images.storeRasterImage(logo);
            } catch (InvalidImageException ex) {
                return badRequest(ex.getMessage());
            }
        }
        String previousLogo;
        try {
            var header = new BallotHeaderSettings(text, layout, font, fontSize, logoPath);
            previousLogo = settings.updateBallotHeader(header, removeLogo || logo != null);
        } catch (RuntimeException ex) {
            images.deleteUnusedImage(logoPath);
            throw ex;
        }
        images.deleteUnusedImage(previousLogo);
        return getAppearance();
    }

    private ResponseEntity<Map<String, String>> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("message", message));
    }

    private boolean isNavbarOption(String id) {
        return MATCH_BALLOT.equals(id) || supportsNavbarColor(id);
    }

    private String storedNavbarColor(String id) {
        return MATCH_BALLOT.equals(id) ? null : id;
    }

    private ResponseEntity<Map<String, String>> invalidNavbarColor() {
        return ResponseEntity.badRequest().body(Map.of("message", "Choose a supported navbar color."));
    }

    private boolean supportsTheme(String id) {
        return registry.themes().stream().anyMatch(theme -> theme.id().equals(id));
    }

    private boolean supportsNavbarColor(String id) {
        return registry.navbarColors().stream().anyMatch(color -> color.id().equals(id));
    }

    private boolean supportsDecoration(String id) {
        return decorations.decorations().stream().anyMatch(decoration -> decoration.id().equals(id));
    }

    public record PublishTheme(String themeId, String navbarColorId) {}
    public record PublishNavbarColor(String colorId) {}
    public record PublishHomeDecoration(String decorationId) {}
    public record Theme(String id, String name, Map<String, String> colors) {}
    public record NavbarColor(String id, String name, String background, String text, String hover, String pressed) {}
    public record ThemeRegistry(String defaultThemeId, List<Theme> themes, List<NavbarColor> navbarColors) {}
    public record DecorationPreset(String id, String name) {}
    public record DecorationRegistry(String defaultDecorationId, List<DecorationPreset> decorations) {}
    public record BallotHeader(String title, String layout, String font, int fontSize, String logoUrl) {}
    public record Appearance(String activeThemeId, List<Theme> themes,
            String activeNavbarColorId, List<NavbarColor> navbarColors, BallotHeader ballotHeader, String homeDecorationId) {}
}
