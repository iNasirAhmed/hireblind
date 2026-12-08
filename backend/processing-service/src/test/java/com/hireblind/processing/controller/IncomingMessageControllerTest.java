package com.hireblind.processing.controller;

import com.hireblind.processing.entity.IncomingMessage;
import com.hireblind.processing.repository.IncomingMessageRepository;
import com.hireblind.processing.security.AuthenticatedUser;
import com.hireblind.processing.service.EmailIngestionService;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class IncomingMessageControllerTest {

    private static final UUID TENANT = UUID.randomUUID();

    private final IncomingMessageRepository repository = mock(IncomingMessageRepository.class);
    private final IncomingMessageController controller =
            new IncomingMessageController(repository, mock(EmailIngestionService.class));

    @Test
    void recruiterInboxResponseMasksSenderAndOmitsRawBody() {
        when(repository.findByTenantIdOrderByReceivedAtDesc(TENANT)).thenReturn(List.of(message()));

        var responses = controller.listIncomingMessages(user("RECRUITER", TENANT));

        assertEquals(1, responses.size());
        assertEquals("c***@example.com", responses.get(0).senderEmail());
        assertNull(responses.get(0).rawBodyVisibleToAdmin());
    }

    @Test
    void ownerInboxResponseIncludesSensitiveRawBody() {
        when(repository.findByTenantIdOrderByReceivedAtDesc(TENANT)).thenReturn(List.of(message()));

        var responses = controller.listIncomingMessages(user("OWNER", TENANT));

        assertEquals("candidate@example.com", responses.get(0).senderEmail());
        assertEquals("Sensitive email body", responses.get(0).rawBodyVisibleToAdmin());
    }

    @Test
    void usersWithoutTenantSeeNothing() {
        assertTrue(controller.listIncomingMessages(user("ADMIN", null)).isEmpty());
        verifyNoInteractions(repository);
    }

    private static AuthenticatedUser user(String role, UUID tenantId) {
        return new AuthenticatedUser(UUID.randomUUID(), "user@example.com", role, tenantId);
    }

    private static IncomingMessage message() {
        return IncomingMessage.builder()
                .id(UUID.randomUUID())
                .tenantId(TENANT)
                .sourceMessageId("<message-id>")
                .subject("Application")
                .senderEmail("candidate@example.com")
                .rawBody("Sensitive email body")
                .receivedAt(OffsetDateTime.now())
                .status("PENDING")
                .createdAt(OffsetDateTime.now())
                .build();
    }
}
