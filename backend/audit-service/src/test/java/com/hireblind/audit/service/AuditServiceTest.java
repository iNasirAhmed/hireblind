package com.hireblind.audit.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.hireblind.audit.dto.AuditEventRequest;
import com.hireblind.audit.entity.AuditEvent;
import com.hireblind.audit.repository.AuditEventRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuditServiceTest {

    private static final UUID TENANT = UUID.randomUUID();

    @Mock
    private AuditEventRepository repository;

    private AuditService service;

    @BeforeEach
    void setUp() {
        service = new AuditService(repository, new ObjectMapper());
    }

    @Test
    void createPersistsTenantAndNormalisedMetadata() {
        when(repository.save(any(AuditEvent.class))).thenAnswer(inv -> inv.getArgument(0));

        service.create(request("{ \"reason\" : \"x\" }"));

        ArgumentCaptor<AuditEvent> captor = ArgumentCaptor.forClass(AuditEvent.class);
        verify(repository).save(captor.capture());
        assertThat(captor.getValue().getTenantId()).isEqualTo(TENANT);
        assertThat(captor.getValue().getMetadataJson()).isEqualTo("{\"reason\":\"x\"}");
    }

    @Test
    void createRejectsInvalidMetadata() {
        assertThrows(IllegalArgumentException.class, () -> service.create(request("not json")));
        assertThrows(IllegalArgumentException.class, () -> service.create(request("[1,2]")));
        verify(repository, never()).save(any());
    }

    @Test
    void listIsScopedToTenantAndCapped() {
        when(repository.search(eq(TENANT), isNull(), isNull(), eq("IDENTITY_REVEALED"), isNull(), any(Pageable.class)))
                .thenReturn(List.of());

        service.list(TENANT, "", null, "IDENTITY_REVEALED", null, 10_000);

        ArgumentCaptor<Pageable> page = ArgumentCaptor.forClass(Pageable.class);
        verify(repository).search(eq(TENANT), isNull(), isNull(), eq("IDENTITY_REVEALED"), isNull(), page.capture());
        assertThat(page.getValue().getPageSize()).isEqualTo(AuditService.MAX_LIMIT);
    }

    @Test
    void usersWithoutTenantSeeNothing() {
        assertThat(service.list(null, null, null, null, null, null)).isEmpty();
        assertThrows(NoSuchElementException.class, () -> service.getById(UUID.randomUUID(), null));
        verifyNoInteractions(repository);
    }

    @Test
    void anotherTenantsEventIsNotFound() {
        UUID id = UUID.randomUUID();
        when(repository.findByIdAndTenantId(id, TENANT)).thenReturn(Optional.empty());
        assertThrows(NoSuchElementException.class, () -> service.getById(id, TENANT));
    }

    private static AuditEventRequest request(String metadata) {
        return new AuditEventRequest(TENANT, "USER", "actor", "IDENTITY_REVEALED", "SUBMISSION",
                UUID.randomUUID().toString(), metadata, "corr-1");
    }
}
