package com.hireblind.processing.repository;

import com.hireblind.processing.entity.IncomingMessage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface IncomingMessageRepository extends JpaRepository<IncomingMessage, UUID> {

    Optional<IncomingMessage> findBySourceMessageId(String sourceMessageId);

    List<IncomingMessage> findByStatus(String status);

    List<IncomingMessage> findByTenantIdOrderByReceivedAtDesc(UUID tenantId);
}
