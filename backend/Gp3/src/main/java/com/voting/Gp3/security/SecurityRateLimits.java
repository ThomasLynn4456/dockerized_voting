package com.voting.Gp3.security;

import java.util.stream.IntStream;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties("app.security.rate-limit")
public record SecurityRateLimits(
        @DefaultValue("600") int apiPerMinute,
        @DefaultValue("10") int loginPerMinute,
        @DefaultValue("5") int loginAccountPer15Minutes,
        @DefaultValue("30") int otpRequestPerMinute,
        @DefaultValue("3") int otpChatPer5Minutes,
        @DefaultValue("120") int otpVerifyPerMinute,
        @DefaultValue("5") int otpAccountPer5Minutes,
        @DefaultValue("20") int telegramLinkPerMinute,
        @DefaultValue("20") int teacherVerifyPerMinute,
        @DefaultValue("50000") int maxKeys) {

    public SecurityRateLimits {
        if (IntStream.of(apiPerMinute, loginPerMinute, loginAccountPer15Minutes, otpRequestPerMinute,
                otpChatPer5Minutes, otpVerifyPerMinute, otpAccountPer5Minutes, telegramLinkPerMinute,
                teacherVerifyPerMinute, maxKeys).anyMatch(value -> value < 1)) {
            throw new IllegalArgumentException("Security rate limits must be positive.");
        }
    }
}
