package com.voting.Gp3.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;

import com.voting.Gp3.Admin;
import com.voting.Gp3.Voter;
import com.voting.Gp3.controller.HomeGalleryController.GalleryDraft;
import com.voting.Gp3.entity.BallotHeaderSettings;
import com.voting.Gp3.entity.HomeGalleryPhoto;
import com.voting.Gp3.repository.AdminRepository;
import com.voting.Gp3.repository.VoterRepository;
import com.voting.Gp3.service.ElectionSettingService;
import com.voting.Gp3.service.HomeGalleryService;
import com.voting.Gp3.service.TeacherVoteTokenService;
import com.voting.Gp3.service.TelegramOtpService;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = {
        "app.security.rate-limit.api-per-minute=40",
        "app.security.rate-limit.login-per-minute=3",
        "app.security.rate-limit.login-account-per15-minutes=2",
        "app.security.rate-limit.otp-request-per-minute=2",
        "app.security.rate-limit.otp-verify-per-minute=2",
        "app.security.rate-limit.teacher-verify-per-minute=2",
        "app.security.rate-limit.telegram-link-per-minute=2"
})
@AutoConfigureMockMvc
class SecurityIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired AdminRepository admins;
    @Autowired VoterRepository voters;
    @Autowired PasswordEncoder encoder;
    @Autowired TeacherVoteTokenService teacherTokens;
    @Autowired ElectionSettingService settings;
    @Autowired HomeGalleryService homeGallery;
    @Autowired ObjectMapper mapper;
    @MockitoBean TelegramOtpService telegram;
    private static final AtomicInteger addresses = new AtomicInteger();
    private String ip;

    @BeforeEach
    void prepare() {
        ip = nextIp();
        reset(telegram);
    }

    @Test
    void apiWritesRequireCsrfAndPublicReadsRemainAvailable() throws Exception {
        mvc.perform(at(post("/api/auth/login")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"test\",\"password\":\"wrong\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("INVALID_CSRF_TOKEN"));
        mvc.perform(at(get("/api/titles"))).andExpect(status().isOk());
        Session security = csrf();
        mvc.perform(at(secured(post("/api/teacher/tokens/batch"), security))
                .contentType(MediaType.APPLICATION_JSON).content("{\"count\":1}"))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void adminsCanToggleVotingWithoutOverwritingTheSavedDeadline() throws Exception {
        String endpoint = "/api/titles/voting-time";
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        var previous = settings.getSetting();
        Instant deadline = Instant.now().plusSeconds(3600).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
        try {
            settings.updateSetting(deadline, true);
            Session visitor = csrf();
            mvc.perform(at(get(endpoint)).session(visitor.session())).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.isClosed").value(true));
            mvc.perform(at(secured(put(endpoint), visitor)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"closed\":false}")).andExpect(status().isForbidden());

            Session administrator = csrf();
            mvc.perform(at(secured(post("/api/auth/login"), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"closed\":false}")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.isClosed").value(false)).andExpect(jsonPath("$.deadline").value(deadline.toString()));

            Instant newDeadline = deadline.plusSeconds(3600);
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"deadline\":\"" + newDeadline + "\"}")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.isClosed").value(false));
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"closed\":true}")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.deadline").value(newDeadline.toString()));
            mvc.perform(at(get(endpoint)).session(visitor.session())).andExpect(status().isOk())
                    .andExpect(jsonPath("$.isClosed").value(true)).andExpect(jsonPath("$.deadline").value(newDeadline.toString()));

            settings.updateSetting(Instant.now().minusSeconds(60), false);
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"closed\":false}")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.isClosed").value(false)).andExpect(jsonPath("$.deadline").value(""));
        } finally {
            settings.updateSetting(previous.getVotingDeadline(), previous.isVotingClosed());
            admins.deleteById(admin.getId());
        }
    }

    @Test
    void themeIsPublicAndOnlyAnAdminCanPublishARegistryId() throws Exception {
        String endpoint = "/api/titles/appearance";
        var previous = settings.getSetting();
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        Voter voter = new Voter(unique());
        voter.setVerified(true);
        voter = voters.save(voter);
        try {
            settings.updateBallotTheme(null);
            mvc.perform(at(get(endpoint))).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.activeThemeId").value("sky-sunflower"))
                    .andExpect(jsonPath("$.themes.length()").value(10));

            Session student = csrf();
            student.session().setAttribute("verifiedStudentId", voter.getId());
            String publish = "{\"themeId\":\"mint-teal\"}";
            mvc.perform(at(secured(put(endpoint), student)).contentType(MediaType.APPLICATION_JSON).content(publish))
                    .andExpect(status().isForbidden());

            Session administrator = csrf();
            mvc.perform(at(secured(post("/api/auth/login"), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            mvc.perform(at(put(endpoint)).session(administrator.session())
                    .contentType(MediaType.APPLICATION_JSON).content(publish))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("INVALID_CSRF_TOKEN"));
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON).content(publish))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.activeThemeId").value("mint-teal"));
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"themeId\":\"unsupported\"}"))
                    .andExpect(status().isBadRequest());

            assertThat(settings.getSetting().getBallotThemeId()).isEqualTo("mint-teal");
            assertThat(settings.getSetting().getVotingDeadline()).isEqualTo(previous.getVotingDeadline());
            assertThat(settings.getSetting().isVotingClosed()).isEqualTo(previous.isVotingClosed());
            mvc.perform(at(get(endpoint)).session(student.session())).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.activeThemeId").value("mint-teal"));
        } finally {
            settings.updateBallotTheme(previous.getBallotThemeId());
            admins.deleteById(admin.getId());
            voters.deleteById(voter.getId());
        }
    }

    @Test
    void navbarColorIsPublishedSeparatelyAndCanFollowTheBallotAgain() throws Exception {
        String appearance = "/api/titles/appearance";
        String navbar = appearance + "/navbar";
        var previous = settings.getSetting();
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        Voter voter = new Voter(unique());
        voter.setVerified(true);
        voter = voters.save(voter);
        String publishApricot = "{\"colorId\":\"apricot\"}";
        try {
            settings.updateBallotTheme("sky-sunflower");
            settings.updateNavbarColor(null);
            mvc.perform(at(get(appearance))).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.activeNavbarColorId").value("match-ballot"))
                    .andExpect(jsonPath("$.navbarColors.length()").value(25));

            Session student = csrf();
            student.session().setAttribute("verifiedStudentId", voter.getId());
            mvc.perform(at(secured(put(navbar), student)).contentType(MediaType.APPLICATION_JSON).content(publishApricot))
                    .andExpect(status().isForbidden());

            Session administrator = csrf();
            mvc.perform(at(secured(post("/api/auth/login"), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            mvc.perform(at(put(navbar)).session(administrator.session())
                    .contentType(MediaType.APPLICATION_JSON).content(publishApricot))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("INVALID_CSRF_TOKEN"));
            mvc.perform(at(secured(put(navbar), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"colorId\":\"unsupported\"}")).andExpect(status().isBadRequest());
            mvc.perform(at(secured(put(navbar), administrator)).contentType(MediaType.APPLICATION_JSON).content(publishApricot))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.activeNavbarColorId").value("apricot"))
                    .andExpect(jsonPath("$.activeThemeId").value("sky-sunflower"));
            assertThat(settings.getSetting().getNavbarColorId()).isEqualTo("apricot");

            mvc.perform(at(secured(put(appearance), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"themeId\":\"mint-teal\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.activeNavbarColorId").value("apricot"));
            mvc.perform(at(get(appearance)).session(student.session())).andExpect(status().isOk())
                    .andExpect(jsonPath("$.activeNavbarColorId").value("apricot"))
                    .andExpect(jsonPath("$.activeThemeId").value("mint-teal"));

            mvc.perform(at(secured(put(appearance), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"themeId\":\"sky-sunflower\",\"navbarColorId\":\"unsupported\"}"))
                    .andExpect(status().isBadRequest());
            assertThat(settings.getSetting().getBallotThemeId()).isEqualTo("mint-teal");
            assertThat(settings.getSetting().getNavbarColorId()).isEqualTo("apricot");

            mvc.perform(at(secured(put(appearance), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"themeId\":\"sky-sunflower\",\"navbarColorId\":\"match-ballot\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.activeNavbarColorId").value("match-ballot"))
                    .andExpect(jsonPath("$.activeThemeId").value("sky-sunflower"));
            assertThat(settings.getSetting().getNavbarColorId()).isNull();

            mvc.perform(at(secured(put(appearance), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"themeId\":\"mint-teal\",\"navbarColorId\":\"plum\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.activeNavbarColorId").value("plum"))
                    .andExpect(jsonPath("$.activeThemeId").value("mint-teal"));

            mvc.perform(at(secured(put(navbar), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"colorId\":\"match-ballot\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.activeNavbarColorId").value("match-ballot"));
            assertThat(settings.getSetting().getNavbarColorId()).isNull();
            assertThat(settings.getSetting().isVotingClosed()).isEqualTo(previous.isVotingClosed());
        } finally {
            settings.updateNavbarColor(previous.getNavbarColorId());
            settings.updateBallotTheme(previous.getBallotThemeId());
            admins.deleteById(admin.getId());
            voters.deleteById(voter.getId());
        }
    }

    @Test
    void homepageDecorationIsValidatedAndSavedSeparatelyFromTheTheme() throws Exception {
        String appearance = "/api/titles/appearance";
        String endpoint = appearance + "/home-decoration";
        String bridge = "{\"decorationId\":\"civil\"}";
        var previous = settings.getSetting();
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        try {
            settings.updateBallotTheme("sky-sunflower");
            settings.updateHomeDecoration(null);
            mvc.perform(at(get(appearance))).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.homeDecorationId").value("none"));
            settings.updateHomeDecoration("retired-preset");
            mvc.perform(at(get(appearance))).andExpect(jsonPath("$.homeDecorationId").value("none"));

            Session visitor = csrf();
            mvc.perform(at(secured(put(endpoint), visitor)).contentType(MediaType.APPLICATION_JSON).content(bridge))
                    .andExpect(status().isForbidden());

            Session administrator = csrf();
            mvc.perform(at(secured(post("/api/auth/login"), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            mvc.perform(at(put(endpoint)).session(administrator.session()).contentType(MediaType.APPLICATION_JSON).content(bridge))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("INVALID_CSRF_TOKEN"));
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"decorationId\":\"unsupported\"}")).andExpect(status().isBadRequest());
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON).content(bridge))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.homeDecorationId").value("civil"))
                    .andExpect(jsonPath("$.activeThemeId").value("sky-sunflower"));
            assertThat(settings.getSetting().getHomeDecorationId()).isEqualTo("civil");

            mvc.perform(at(secured(put(appearance), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"themeId\":\"mint-teal\"}")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.homeDecorationId").value("civil"));
            mvc.perform(at(get(appearance))).andExpect(jsonPath("$.activeThemeId").value("mint-teal"))
                    .andExpect(jsonPath("$.homeDecorationId").value("civil"));
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"decorationId\":\"none\"}")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.homeDecorationId").value("none"));
        } finally {
            settings.updateHomeDecoration(previous.getHomeDecorationId());
            settings.updateBallotTheme(previous.getBallotThemeId());
            admins.deleteById(admin.getId());
        }
    }

    @Test
    void adminCanPublishWelcomeTextAndRasterPhotoForStudents() throws Exception {
        String endpoint = "/api/welcome";
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        var previous = settings.getSetting();
        byte[] png = Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==");
        var photo = new MockMultipartFile("image", "campus.png", "image/png", png);
        try {
            mvc.perform(at(get(endpoint))).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.intro").isString())
                    .andExpect(jsonPath("$.imageUrl").doesNotExist());

            Session student = csrf();
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(photo).param("intro", "Private"), student)))
                    .andExpect(status().isForbidden());

            Session administrator = csrf();
            mvc.perform(at(secured(post("/api/auth/login"), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            mvc.perform(at(multipart(HttpMethod.PUT, endpoint).file(photo).param("intro", "No CSRF"))
                    .session(administrator.session())).andExpect(status().isForbidden());

            var badPhoto = new MockMultipartFile("image", "campus.png", "image/png", "<svg/>".getBytes());
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(badPhoto).param("intro", "Rejected"), administrator)))
                    .andExpect(status().isBadRequest());
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).param("intro", "a".repeat(241)), administrator)))
                    .andExpect(status().isBadRequest());

            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(photo).param("intro", "  Welcome, students!  "), administrator)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.intro").value("Welcome, students!"));
            String imageUrl = "/api/" + settings.getSetting().getWelcomeImage();
            mvc.perform(at(get(endpoint)).session(student.session())).andExpect(status().isOk())
                    .andExpect(jsonPath("$.intro").value("Welcome, students!"))
                    .andExpect(jsonPath("$.imageUrl").value(imageUrl));
            mvc.perform(at(get(imageUrl))).andExpect(status().isOk())
                    .andExpect(header().string("Content-Type", "image/png"));

            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).param("intro", "").param("resetImage", "true"), administrator)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.intro").value(""))
                    .andExpect(jsonPath("$.imageUrl").doesNotExist());
            mvc.perform(at(get(imageUrl))).andExpect(status().isNotFound());
            assertThat(settings.getSetting().getBallotThemeId()).isEqualTo(previous.getBallotThemeId());
            assertThat(settings.getSetting().isVotingClosed()).isEqualTo(previous.isVotingClosed());
        } finally {
            settings.updateWelcome(previous.getWelcomeIntro(), true, previous.getWelcomeImage());
            admins.deleteById(admin.getId());
        }
    }

    @Test
    void homeGalleryIsPublishedByAdminsAndRejectsStaleEdits() throws Exception {
        String endpoint = "/api/home/gallery";
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        byte[] png = Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==");
        var first = new MockMultipartFile("photos", "first.png", "image/png", png);
        var second = new MockMultipartFile("photos", "second.png", "image/png", png);
        var invalid = new MockMultipartFile("photos", "invalid.png", "image/png", "<svg/>".getBytes());
        var initial = galleryDraft(List.of(), List.of(new HomeGalleryPhoto(null, "Campus"), new HomeGalleryPhoto(null, "Freshers")));
        try {
            mvc.perform(at(get(endpoint))).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store")).andExpect(jsonPath("$.length()").value(0));
            Session visitor = csrf();
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(initial).file(first).file(second), visitor)))
                    .andExpect(status().isForbidden());
            Session administrator = csrf();
            mvc.perform(at(secured(post("/api/auth/login"), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            mvc.perform(at(multipart(HttpMethod.PUT, endpoint).file(initial).file(first).file(second))
                    .session(administrator.session())).andExpect(status().isForbidden());
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(initial).file(first).file(invalid), administrator)))
                    .andExpect(status().isBadRequest());
            assertThat(homeGallery.getPhotos()).isEmpty();

            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(initial).file(first).file(second), administrator)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$[0].alt").value("Campus"));
            List<HomeGalleryPhoto> published = homeGallery.getPhotos();
            mvc.perform(at(get(published.getFirst().src()))).andExpect(status().isOk()).andExpect(content().bytes(png));
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(initial).file(first).file(second), administrator)))
                    .andExpect(status().isConflict());

            var reorder = galleryDraft(published, List.of(published.getLast(), published.getFirst()));
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(reorder), administrator))).andExpect(status().isOk());
            mvc.perform(at(get(endpoint))).andExpect(status().isOk()).andExpect(jsonPath("$[0].alt").value("Freshers"));
            var remove = galleryDraft(homeGallery.getPhotos(), List.of(published.getLast()));
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(remove), administrator))).andExpect(status().isOk());
            mvc.perform(at(get(published.getFirst().src()))).andExpect(status().isNotFound());
        } finally {
            homeGallery.publish(homeGallery.getPhotos(), List.of(), List.of());
            admins.deleteById(admin.getId());
        }
    }

    private MockMultipartFile galleryDraft(List<HomeGalleryPhoto> original, List<HomeGalleryPhoto> photos) throws Exception {
        return new MockMultipartFile("gallery", "gallery.json", MediaType.APPLICATION_JSON_VALUE,
                mapper.writeValueAsBytes(new GalleryDraft(original, photos)));
    }

    @Test
    void ballotHeaderIsEditableByAdminsAndPreservesTheLiveSchedule() throws Exception {
        String appearance = "/api/titles/appearance";
        String endpoint = appearance + "/header";
        var previous = settings.getSetting();
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        var bitmap = new ByteArrayOutputStream();
        assertThat(ImageIO.write(new BufferedImage(800, 500, BufferedImage.TYPE_3BYTE_BGR), "bmp", bitmap)).isTrue();
        byte[] logoBytes = bitmap.toByteArray();
        assertThat(logoBytes.length).isGreaterThan(1_048_576);
        var logo = new MockMultipartFile("logo", "event.bmp", "application/octet-stream", logoBytes);
        try {
            settings.updateBallotHeader(BallotHeaderSettings.DEFAULT, true);
            mvc.perform(at(get(appearance))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.ballotHeader.title").value("MTU Student King & Queen"))
                    .andExpect(jsonPath("$.ballotHeader.logoUrl").doesNotExist());

            Session visitor = csrf();
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(logo), visitor)))
                    .andExpect(status().isForbidden());
            Session administrator = csrf();
            mvc.perform(at(secured(post("/api/auth/login"), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            mvc.perform(at(multipart(HttpMethod.PUT, endpoint).file(logo).session(administrator.session())))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("INVALID_CSRF_TOKEN"));

            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).param("title", "New ballot")
                    .param("font", "custom").param("layout", "centered").param("fontSize", "52"), administrator)))
                    .andExpect(status().isBadRequest());
            var invalidLogo = new MockMultipartFile("logo", "logo.png", "image/png", "<svg/>".getBytes());
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(invalidLogo).param("title", "New ballot")
                    .param("font", "serif").param("layout", "centered").param("fontSize", "52"), administrator)))
                    .andExpect(status().isBadRequest());

            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).file(logo).param("title", "  New ballot  ")
                    .param("font", "playfair").param("layout", "centered").param("fontSize", "52"), administrator)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.ballotHeader.title").value("New ballot"));
            String logoUrl = "/api/" + settings.getSetting().getBallotHeader().logoPath();
            mvc.perform(at(get(appearance)).session(visitor.session())).andExpect(status().isOk())
                    .andExpect(jsonPath("$.ballotHeader.font").value("playfair"))
                    .andExpect(jsonPath("$.ballotHeader.layout").value("centered"))
                    .andExpect(jsonPath("$.ballotHeader.fontSize").value(52))
                    .andExpect(jsonPath("$.ballotHeader.logoUrl").value(logoUrl));
            mvc.perform(at(get(logoUrl))).andExpect(status().isOk())
                    .andExpect(header().string("Content-Type", "image/bmp"))
                    .andExpect(content().bytes(logoBytes));

            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).param("title", "Retitled ballot")
                    .param("font", "inter").param("layout", "side-by-side").param("fontSize", "40"), administrator)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.ballotHeader.logoUrl").value(logoUrl));
            mvc.perform(at(secured(multipart(HttpMethod.PUT, endpoint).param("title", "Retitled ballot")
                    .param("font", "inter").param("layout", "side-by-side").param("fontSize", "40")
                    .param("removeLogo", "true"), administrator)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.ballotHeader.logoUrl").doesNotExist());
            mvc.perform(at(get(logoUrl))).andExpect(status().isNotFound());
            assertThat(settings.getSetting().getVotingDeadline()).isEqualTo(previous.getVotingDeadline());
            assertThat(settings.getSetting().isVotingClosed()).isEqualTo(previous.isVotingClosed());
        } finally {
            settings.updateBallotHeader(previous.getBallotHeader(), true);
            admins.deleteById(admin.getId());
        }
    }

    @Test
    void savingWeightsRequiresCurrentAdminCredentialsAndLimitsFailures() throws Exception {
        String endpoint = "/api/titles/vote-weights";
        var previous = settings.getVoteWeights();
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        Admin other = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("other-password")));
        String change = "{\"student\":70,\"username\":\"" + admin.getName() + "\",\"password\":\"valid-password\"}";
        try {
            Session student = csrf();
            mvc.perform(at(get(endpoint))).andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.student").value(previous.student()));
            mvc.perform(at(secured(put(endpoint), student)).contentType(MediaType.APPLICATION_JSON).content(change))
                    .andExpect(status().isForbidden());

            Session administrator = csrf();
            mvc.perform(at(secured(post("/api/auth/login"), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            mvc.perform(at(put(endpoint)).session(administrator.session()).contentType(MediaType.APPLICATION_JSON).content(change))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("INVALID_CSRF_TOKEN"));
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"student\":70}")).andExpect(status().isBadRequest());
            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON)
                    .content(change.replace("\"student\":70", "\"student\":101"))).andExpect(status().isBadRequest());
            assertThat(settings.getVoteWeights()).isEqualTo(previous);

            mvc.perform(at(secured(put(endpoint), administrator)).contentType(MediaType.APPLICATION_JSON).content(change))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.student").value(70))
                    .andExpect(jsonPath("$.teacher").value(30));
            mvc.perform(at(get(endpoint)).session(student.session())).andExpect(status().isOk())
                    .andExpect(jsonPath("$.student").value(70));

            String otherCredentials = "{\"student\":80,\"username\":\"" + other.getEmail() + "\",\"password\":\"other-password\"}";
            mvc.perform(at(secured(put(endpoint), administrator), nextIp()).contentType(MediaType.APPLICATION_JSON)
                    .content(otherCredentials)).andExpect(status().isUnauthorized());
            mvc.perform(at(secured(put(endpoint), administrator), nextIp()).contentType(MediaType.APPLICATION_JSON)
                    .content(change.replace("valid-password", "wrong-password"))).andExpect(status().isUnauthorized());
            mvc.perform(at(secured(put(endpoint), administrator), nextIp()).contentType(MediaType.APPLICATION_JSON)
                    .content(change)).andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
            assertThat(settings.getVoteWeights().student()).isEqualTo(70);
        } finally {
            settings.updateVoteWeights(previous.student());
            admins.deleteById(admin.getId());
            admins.deleteById(other.getId());
        }
    }

    @Test
    void failedLoginIsLimitedByAccountAcrossIpsAndAliases() throws Exception {
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        try {
            Session security = csrf();
            for (String identifier : List.of(admin.getEmail().toUpperCase(), admin.getName())) {
                mvc.perform(at(secured(post("/api/auth/login"), security), nextIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + identifier + "\",\"password\":\"wrong\"}"))
                        .andExpect(status().isUnauthorized());
            }
            mvc.perform(at(secured(post("/api/auth/login"), security), nextIp())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"wrong\"}"))
                    .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"))
                    .andExpect(jsonPath("$.retryAfter").isNumber());
        } finally {
            admins.deleteById(admin.getId());
        }
    }

    @Test
    void loginIpLimitCannotBeBypassedBySpoofedForwardingHeaders() throws Exception {
        Session security = csrf();
        for (int i = 0; i < 4; i++) {
            var result = mvc.perform(at(secured(post("/api/auth/login"), security))
                    .header("X-Forwarded-For", "203.0.113." + i)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + unique() + "\",\"password\":\"wrong\"}"));
            if (i < 3) result.andExpect(status().isUnauthorized());
            else result.andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        }
    }

    @Test
    void successfulAdminAndTeacherAuthenticationRotateSessionIds() throws Exception {
        Admin admin = admins.save(new Admin(unique(), unique() + "@example.test", encoder.encode("valid-password")));
        var teacher = teacherTokens.createToken("Security test");
        try {
            Session security = csrf();
            int adminTimeout = security.session().getServletContext().getSessionTimeout() * 60;
            security.session().setMaxInactiveInterval(21_600);
            String before = security.session().getId();
            mvc.perform(at(secured(post("/api/auth/login"), security)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            assertThat(security.session().getId()).isNotEqualTo(before);
            assertThat(security.session().getMaxInactiveInterval()).isEqualTo(adminTimeout);
            mvc.perform(at(get("/api/auth/session")).session(security.session())).andExpect(status().isOk());

            Session teacherSession = csrf();
            before = teacherSession.session().getId();
            mvc.perform(at(secured(post("/api/teacher/verify"), teacherSession))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"token\":\"" + teacher.getToken() + "\"}"))
                    .andExpect(status().isOk());
            assertThat(teacherSession.session().getId()).isNotEqualTo(before);
            assertThat(teacherSession.session().getAttribute("verifiedTeacherToken")).isEqualTo(teacher.getToken());
        } finally {
            admins.deleteById(admin.getId());
            teacherTokens.deleteToken(teacher.getId());
        }
    }

    @Test
    void failedTelegramLaunchAppearsInTheSameBrowserAndClearsAfterRetry() throws Exception {
        Session browser = csrf();
        when(telegram.isConfigured()).thenReturn(true);
        when(telegram.createLinkToken()).thenReturn(unique());
        when(telegram.createLinkUrl(anyString()))
                .thenThrow(new IllegalStateException("Couldn’t reach Telegram. Try connecting again shortly."))
                .thenReturn("https://t.me/example");

        mvc.perform(at(get("/api/telegram/launch")).session(browser.session()))
                .andExpect(status().isBadGateway());
        mvc.perform(at(get("/api/telegram/link/status")).session(browser.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.error").value("Couldn’t reach Telegram. Try connecting again shortly."));
        mvc.perform(at(get("/api/telegram/link/status")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.error").value(""));

        mvc.perform(at(get("/api/telegram/launch")).session(browser.session()))
                .andExpect(status().isFound());
        mvc.perform(at(get("/api/telegram/link/status")).session(browser.session()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.error").value(""));
    }

    @Test
    void otpDeliveryUsesOnlyTheTelegramAccountLinkedToTheBrowser() throws Exception {
        when(telegram.isConfigured()).thenReturn(true);
        String linked = unique();
        String other = unique();
        Session unlinked = csrf();
        String unexpectedBody = "{\"telegramAccountId\":\"" + other + "\"}";
        mvc.perform(at(secured(post("/api/voters/request-otp"), unlinked))
                .contentType(MediaType.APPLICATION_JSON).content(unexpectedBody)).andExpect(status().isForbidden());

        Session browser = linkedBrowser(linked);
        try {
            mvc.perform(at(get("/api/telegram/link/status")).session(browser.session()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.linked").value(true))
                    .andExpect(jsonPath("$.chatId").doesNotExist());
            mvc.perform(at(secured(post("/api/voters/request-otp"), browser))
                    .contentType(MediaType.APPLICATION_JSON).content(unexpectedBody)).andExpect(status().isOk());
            verify(telegram).sendOtp(eq(linked), anyString());
            verify(telegram, never()).sendOtp(eq(other), anyString());
            assertThat(voters.findByTelegramAccountId(other)).isEmpty();
        } finally {
            voters.findByTelegramAccountId(linked).ifPresent(voters::delete);
        }
    }

    @Test
    void otpVerificationIsLimitedByTelegramAccountAcrossDifferentIps() throws Exception {
        String account = unique();
        Session browser = linkedBrowser(account);
        try {
            mvc.perform(at(secured(post("/api/voters/request-otp"), browser))).andExpect(status().isOk());
            var delivered = ArgumentCaptor.forClass(String.class);
            verify(telegram).sendOtp(eq(account), delivered.capture());
            String wrongCode = "000000".equals(delivered.getValue()) ? "111111" : "000000";
            for (int i = 0; i < 6; i++) {
                var result = mvc.perform(at(secured(post("/api/voters/verify-otp"), browser), nextIp())
                        .contentType(MediaType.APPLICATION_JSON).content(otpBody(wrongCode)));
                if (i < 5) result.andExpect(status().isBadRequest());
                else result.andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
            }
        } finally {
            voters.findByTelegramAccountId(account).ifPresent(voters::delete);
        }
    }

    @Test
    void concurrentOtpRequestsFromTwoBrowsersUseOneAccountAndShareTheCooldown() throws Exception {
        String account = unique();
        Session firstBrowser = linkedBrowser(account);
        Session secondBrowser = linkedBrowser(account);
        try (var executor = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            var first = executor.submit(() -> {
                start.await();
                return mvc.perform(at(secured(post("/api/voters/request-otp"), firstBrowser), nextIp()))
                        .andReturn().getResponse().getStatus();
            });
            var second = executor.submit(() -> {
                start.await();
                return mvc.perform(at(secured(post("/api/voters/request-otp"), secondBrowser), nextIp()))
                        .andReturn().getResponse().getStatus();
            });
            start.countDown();
            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 429);
            assertThat(voters.findByTelegramAccountId(account)).isPresent();
            verify(telegram).sendOtp(eq(account), anyString());
        } finally {
            voters.findByTelegramAccountId(account).ifPresent(voters::delete);
        }
    }

    @Test
    void otpIssuanceIsLimitedAcrossSessionsEvenAfterTheAccountCooldown() throws Exception {
        String account = unique();
        try {
            for (int i = 0; i < 4; i++) {
                var result = mvc.perform(at(secured(post("/api/voters/request-otp"), linkedBrowser(account)), nextIp()));
                if (i < 3) {
                    result.andExpect(status().isOk());
                    Voter voter = voters.findByTelegramAccountId(account).orElseThrow();
                    voter.setOtpRequestedAt(Instant.now().minusSeconds(61));
                    voters.save(voter);
                } else {
                    result.andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
                }
            }
        } finally {
            voters.findByTelegramAccountId(account).ifPresent(voters::delete);
        }
    }

    @Test
    void studentCanSignInWithTelegramAndKeepTheSameVotingHistory() throws Exception {
        String account = unique();
        Voter returning = new Voter(account);
        returning.getVotedTitles().add("king");
        returning = voters.save(returning);
        Session security = linkedBrowser(account);
        int initialTimeout = security.session().getMaxInactiveInterval();
        try {
            mvc.perform(at(secured(post("/api/voters/request-otp"), security))).andExpect(status().isOk());
            assertThat(security.session().getMaxInactiveInterval()).isEqualTo(initialTimeout);
            var deliveredOtp = ArgumentCaptor.forClass(String.class);
            verify(telegram).sendOtp(eq(account), deliveredOtp.capture());
            var voter = voters.findByTelegramAccountId(account).orElseThrow();
            assertThat(voter.getId()).isEqualTo(returning.getId());
            assertThat(encoder.matches(deliveredOtp.getValue(), voter.getOtpHash())).isTrue();

            Session otherBrowser = linkedBrowser(account);
            mvc.perform(at(secured(post("/api/voters/verify-otp"), otherBrowser), nextIp())
                    .contentType(MediaType.APPLICATION_JSON).content(otpBody(deliveredOtp.getValue())))
                    .andExpect(status().isForbidden());

            String sessionId = security.session().getId();
            mvc.perform(at(secured(post("/api/voters/verify-otp"), security))
                    .contentType(MediaType.APPLICATION_JSON).content(otpBody(deliveredOtp.getValue())))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.voterId").value(voter.getId()));
            assertThat(security.session().getId()).isNotEqualTo(sessionId);
            assertThat(security.session().getMaxInactiveInterval()).isEqualTo(21_600);
            mvc.perform(at(get("/api/voters/me")).session(security.session()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.authenticated").value(true))
                    .andExpect(jsonPath("$.votedTitles[0]").value("king"))
                    .andExpect(jsonPath("$.phoneNumber").doesNotExist())
                    .andExpect(jsonPath("$.telegramAccountId").doesNotExist());
            mvc.perform(at(secured(post("/api/voters/logout"), security))).andExpect(status().isOk());
            assertThat(security.session().isInvalid()).isTrue();
        } finally {
            voters.deleteById(returning.getId());
        }
    }

    @Test
    void otpIsConsumedExactlyOnceEvenForConcurrentVerification() throws Exception {
        String account = unique();
        Session browser = linkedBrowser(account);
        try (var executor = Executors.newFixedThreadPool(2)) {
            mvc.perform(at(secured(post("/api/voters/request-otp"), browser))).andExpect(status().isOk());
            var delivered = ArgumentCaptor.forClass(String.class);
            verify(telegram).sendOtp(eq(account), delivered.capture());
            String body = otpBody(delivered.getValue());
            String initialSessionId = browser.session().getId();
            CountDownLatch start = new CountDownLatch(1);
            var first = executor.submit(() -> {
                start.await();
                return mvc.perform(at(secured(post("/api/voters/verify-otp"), browser), nextIp())
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
            });
            var second = executor.submit(() -> {
                start.await();
                return mvc.perform(at(secured(post("/api/voters/verify-otp"), browser), nextIp())
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
            });
            start.countDown();
            var outcomes = List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS));
            assertThat(outcomes).contains(200).anyMatch(status -> status == 400 || status == 403);
            assertThat(voters.findByTelegramAccountId(account).orElseThrow().getOtpHash()).isNull();
            assertThat(browser.session().getId()).isNotEqualTo(initialSessionId);
        } finally {
            voters.findByTelegramAccountId(account).ifPresent(voters::delete);
        }
    }

    private Session linkedBrowser(String account) throws Exception {
        when(telegram.isConfigured()).thenReturn(true);
        Session browser = csrf();
        String link = unique();
        browser.session().setAttribute("telegramLinkToken", link);
        when(telegram.getLinkedChat(link)).thenReturn(account);
        return browser;
    }

    private String otpBody(String code) {
        return "{\"otp\":\"" + code + "\"}";
    }

    @Test
    void publicOtpTeacherAndTelegramEndpointsHaveIndependentIpLimits() throws Exception {
        Session security = csrf();
        for (String endpoint : List.of("/api/voters/request-otp", "/api/voters/verify-otp", "/api/teacher/verify")) {
            String client = nextIp();
            for (int i = 0; i < 3; i++) {
                var result = mvc.perform(at(secured(post(endpoint), security), client)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"));
                if (i == 2) result.andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
                else assertThat(result.andReturn().getResponse().getStatus()).isNotEqualTo(429);
            }
        }
        when(telegram.createLinkToken()).thenReturn(unique());
        when(telegram.createLinkUrl(anyString())).thenReturn("https://t.me/test?start=test");
        for (int i = 0; i < 3; i++) {
            var result = mvc.perform(at(get("/api/telegram/link")).session(security.session()));
            if (i < 2) result.andExpect(status().isOk());
            else result.andExpect(status().isTooManyRequests());
        }
    }

    @Test
    void globalApiLimitAlsoCoversPublicReads() throws Exception {
        for (int i = 0; i < 41; i++) {
            var result = mvc.perform(at(get("/api/voters/me")));
            if (i < 40) result.andExpect(status().isOk());
            else result.andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        }
    }

    private Session csrf() throws Exception {
        var result = mvc.perform(at(get("/api/auth/csrf"))).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store")).andReturn();
        var session = (MockHttpSession) result.getRequest().getSession(false);
        var token = (org.springframework.security.web.csrf.CsrfToken) result.getRequest().getAttribute("_csrf");
        return new Session(session, token.getHeaderName(), token.getToken());
    }
    private <T extends AbstractMockHttpServletRequestBuilder<T>> T secured(T builder, Session session) {
        return builder.session(session.session()).header(session.header(), session.token());
    }
    private <T extends AbstractMockHttpServletRequestBuilder<T>> T at(T builder) { return at(builder, ip); }
    private <T extends AbstractMockHttpServletRequestBuilder<T>> T at(T builder, String client) {
        return builder.with(request -> { request.setRemoteAddr(client); return request; });
    }
    private String nextIp() { return "198.51.100." + addresses.incrementAndGet(); }
    private String unique() { return UUID.randomUUID().toString().replace("-", ""); }
    private record Session(MockHttpSession session, String header, String token) {}
}
