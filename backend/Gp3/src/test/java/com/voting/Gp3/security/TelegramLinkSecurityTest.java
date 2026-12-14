package com.voting.Gp3.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.Instant;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import com.voting.Gp3.service.TelegramOtpService;

class TelegramLinkSecurityTest {
    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final TelegramOtpService service = new TelegramOtpService(builder, "test-token",
            "https://telegram.test", "%s", "http://localhost/welcome");

    @Test
    void firstPrivateChatWinsAndASecondChatCannotReplaceIt() {
        String token = service.createLinkToken();
        server.expect(requestTo("https://telegram.test/bottest-token/getUpdates?offset=0"))
                .andRespond(withSuccess("{\"result\":[" + update(token, "111", "private") + ","
                        + update(token, "222", "private") + "]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://telegram.test/bottest-token/sendMessage"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        service.receiveLinkUpdates();
        assertThat(service.getLinkedChat(token)).isEqualTo("111");
        server.verify();
    }

    @Test
    void groupChatsAndExpiredLinksCannotReceiveAnOtpLink() {
        String expired = service.createLinkToken();
        String group = service.createLinkToken();
        expiries().put(expired, Instant.now().minusSeconds(1));
        server.expect(requestTo("https://telegram.test/bottest-token/getUpdates?offset=0"))
                .andRespond(withSuccess("{\"result\":[" + update(expired, "111", "private") + ","
                        + update(group, "222", "group") + "]}", MediaType.APPLICATION_JSON));
        service.receiveLinkUpdates();
        assertThat(service.getLinkedChat(expired)).isNull();
        assertThat(service.getLinkedChat(group)).isNull();
        service.removeExpiredLinks();
        assertThat(expiries()).doesNotContainKey(expired).containsKey(group);
        server.verify();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Instant> expiries() {
        return (Map<String, Instant>) ReflectionTestUtils.getField(service, "linkExpiry");
    }

    private String update(String token, String chat, String type) {
        return "{\"update_id\":1,\"message\":{\"chat\":{\"id\":\"" + chat + "\",\"type\":\"" + type
                + "\"},\"text\":\"/start " + token + "\"}}";
    }
}
