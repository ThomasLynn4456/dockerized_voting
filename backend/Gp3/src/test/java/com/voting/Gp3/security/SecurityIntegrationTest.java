package com.voting.Gp3.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.voting.Gp3.Admin;
import com.voting.Gp3.Voter;
import com.voting.Gp3.repository.AdminRepository;
import com.voting.Gp3.repository.VoterRepository;
import com.voting.Gp3.service.TeacherVoteTokenService;
import com.voting.Gp3.service.TelegramOtpService;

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
            String before = security.session().getId();
            mvc.perform(at(secured(post("/api/auth/login"), security)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"" + admin.getEmail() + "\",\"password\":\"valid-password\"}"))
                    .andExpect(status().isOk());
            assertThat(security.session().getId()).isNotEqualTo(before);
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
    void otpDeliveryRejectsUnlinkedOrSpoofedChatAndCannotRebindAnExistingVoter() throws Exception {
        when(telegram.isConfigured()).thenReturn(true);
        Session security = csrf();
        String phone = unique();
        String body = "{\"phoneNumber\":\"" + phone
                + "\",\"telegramChatId\":\"attacker\"}";
        mvc.perform(at(secured(post("/api/voters/request-otp"), security))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        security.session().setAttribute("telegramLinkToken", "linked-session");
        when(telegram.getLinkedChat("linked-session")).thenReturn("owner");
        mvc.perform(at(secured(post("/api/voters/request-otp"), security))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());

        Voter voter = new Voter(phone);
        voter.setTelegramChatId("original-chat");
        voter = voters.save(voter);
        try {
            mvc.perform(at(secured(post("/api/voters/request-otp"), security), nextIp())
                    .contentType(MediaType.APPLICATION_JSON).content(body.replace("attacker", "owner")))
                    .andExpect(status().isForbidden());
            assertThat(voters.findById(voter.getId()).orElseThrow().getTelegramChatId()).isEqualTo("original-chat");
            verify(telegram, never()).sendOtp(anyString(), anyString());
        } finally {
            voters.deleteById(voter.getId());
        }
    }

    @Test
    void otpVerificationIsLimitedByPhoneAcrossDifferentIps() throws Exception {
        Session security = csrf();
        String body = "{\"phoneNumber\":\"" + unique() + "\",\"otp\":\"000000\"}";
        for (int i = 0; i < 6; i++) {
            var result = mvc.perform(at(secured(post("/api/voters/verify-otp"), security), nextIp())
                    .contentType(MediaType.APPLICATION_JSON).content(body));
            if (i < 5) result.andExpect(status().isBadRequest());
            else result.andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        }
    }

    @Test
    void phoneVariantsMatchingTheSameDatabaseRecordShareOneAttemptCounter() throws Exception {
        Voter voter = new Voter("security" + unique());
        voter.setOtpHash(encoder.encode("123456"));
        voter.setOtpExpiresAt(Instant.now().plusSeconds(300));
        voter = voters.save(voter);
        try {
            Session security = csrf();
            for (int i = 0; i < 6; i++) {
                String phone = i % 2 == 0 ? voter.getPhoneNumber() : voter.getPhoneNumber().toUpperCase();
                var result = mvc.perform(at(secured(post("/api/voters/verify-otp"), security), nextIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phoneNumber\":\"" + phone + "\",\"otp\":\"000000\"}"));
                if (i < 5) result.andExpect(status().isBadRequest());
                else result.andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
            }
        } finally {
            voters.deleteById(voter.getId());
        }
    }

    @Test
    void otpIssuanceIsLimitedByLinkedChatAcrossPhoneNumbers() throws Exception {
        when(telegram.isConfigured()).thenReturn(true);
        Session security = csrf();
        security.session().setAttribute("telegramLinkToken", unique());
        String chat = unique();
        when(telegram.getLinkedChat((String) security.session().getAttribute("telegramLinkToken"))).thenReturn(chat);
        try {
            for (int i = 0; i < 4; i++) {
                var result = mvc.perform(at(secured(post("/api/voters/request-otp"), security), nextIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phoneNumber\":\"" + chat + i
                                + "\",\"telegramChatId\":\"" + chat + "\"}"));
                if (i < 3) result.andExpect(status().isOk());
                else result.andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
            }
        } finally {
            for (int i = 0; i < 4; i++) voters.findByPhoneNumber(chat + i).ifPresent(voters::delete);
        }
    }

    @Test
    void studentCanRequestAndVerifyOtpWithOnlyPhoneAndLinkedTelegram() throws Exception {
        when(telegram.isConfigured()).thenReturn(true);
        Session security = csrf();
        String phone = unique();
        String chat = unique();
        String link = unique();
        security.session().setAttribute("telegramLinkToken", link);
        when(telegram.getLinkedChat(link)).thenReturn(chat);
        try {
            mvc.perform(at(secured(post("/api/voters/request-otp"), security))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"phoneNumber\":\"" + phone + "\",\"telegramChatId\":\"" + chat + "\"}"))
                    .andExpect(status().isOk());
            var deliveredOtp = ArgumentCaptor.forClass(String.class);
            verify(telegram).sendOtp(eq(chat), deliveredOtp.capture());
            var voter = voters.findByPhoneNumber(phone).orElseThrow();
            assertThat(encoder.matches(deliveredOtp.getValue(), voter.getOtpHash())).isTrue();
            String sessionId = security.session().getId();
            mvc.perform(at(secured(post("/api/voters/verify-otp"), security))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"phoneNumber\":\"" + phone + "\",\"otp\":\"" + deliveredOtp.getValue() + "\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.voterId").value(voter.getId()))
                    .andExpect(jsonPath("$.username").doesNotExist()).andExpect(jsonPath("$.major").doesNotExist());
            assertThat(security.session().getId()).isNotEqualTo(sessionId);
            mvc.perform(at(get("/api/voters/me")).session(security.session()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.authenticated").value(true))
                    .andExpect(jsonPath("$.phoneNumber").value(phone)).andExpect(jsonPath("$.hasVoted").value(false))
                    .andExpect(jsonPath("$.username").doesNotExist()).andExpect(jsonPath("$.major").doesNotExist());
        } finally {
            voters.findByPhoneNumber(phone).ifPresent(voters::delete);
        }
    }

    @Test
    void otpIsConsumedExactlyOnceEvenForConcurrentVerification() throws Exception {
        Voter voter = new Voter(unique());
        voter.setOtpHash(encoder.encode("123456"));
        voter.setOtpExpiresAt(Instant.now().plusSeconds(300));
        voter = voters.save(voter);
        String body = "{\"phoneNumber\":\"" + voter.getPhoneNumber() + "\",\"otp\":\"123456\"}";
        Session a = csrf();
        Session b = csrf();
        String beforeA = a.session().getId();
        String beforeB = b.session().getId();
        try (var executor = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            var first = executor.submit(() -> {
                start.await();
                return mvc.perform(at(secured(post("/api/voters/verify-otp"), a), nextIp())
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
            });
            var second = executor.submit(() -> {
                start.await();
                return mvc.perform(at(secured(post("/api/voters/verify-otp"), b), nextIp())
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
            });
            start.countDown();
            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 400);
            assertThat(voters.findById(voter.getId()).orElseThrow().getOtpHash()).isNull();
            if (a.session().getAttribute("verifiedStudentId") != null) assertThat(a.session().getId()).isNotEqualTo(beforeA);
            else assertThat(b.session().getId()).isNotEqualTo(beforeB);
        } finally {
            voters.deleteById(voter.getId());
        }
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
    private MockHttpServletRequestBuilder secured(MockHttpServletRequestBuilder builder, Session session) {
        return builder.session(session.session()).header(session.header(), session.token());
    }
    private MockHttpServletRequestBuilder at(MockHttpServletRequestBuilder builder) { return at(builder, ip); }
    private MockHttpServletRequestBuilder at(MockHttpServletRequestBuilder builder, String client) {
        return builder.with(request -> { request.setRemoteAddr(client); return request; });
    }
    private String nextIp() { return "198.51.100." + addresses.incrementAndGet(); }
    private String unique() { return UUID.randomUUID().toString().replace("-", ""); }
    private record Session(MockHttpSession session, String header, String token) {}
}
