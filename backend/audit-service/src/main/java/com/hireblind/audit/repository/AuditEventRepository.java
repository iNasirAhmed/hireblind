package com.hireblind.audit.repository;

import com.hireblind.audit.entity.AuditEvent;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AuditEventRepository extends JpaRepository<AuditEvent, UUID> {

    Optional<AuditEvent> findByIdAndTenantId(UUID id, UUID tenantId);

    /** Tenant-scoped search; every filter is optional. */
    @Query("""
            SELECT e FROM AuditEvent e
            WHERE e.tenantId = :tenantId
              AND (:entityType IS NULL OR e.entityType = :entityType)
              AND (:entityId IS NULL OR e.entityId = :entityId)
              AND (:actionType IS NULL OR e.actionType = :actionType)
              AND (:actorId IS NULL OR e.actorId = :actorId)
            ORDER BY e.timestamp DESC
            """)
    List<AuditEvent> search(@Param("tenantId") UUID tenantId,
                            @Param("entityType") String entityType,
                            @Param("entityId") String entityId,
                            @Param("actionType") String actionType,
                            @Param("actorId") String actorId,
                            Pageable pageable);
}
