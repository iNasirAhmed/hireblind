package com.hireblind.processing.repository;

import com.hireblind.processing.entity.ProcessingStatus;
import com.hireblind.processing.entity.Submission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Submission persistence. User-facing reads are always scoped by tenant; campaign-scoped
 * methods must only be called after the campaign's tenant has been verified.
 */
@Repository
public interface SubmissionRepository extends JpaRepository<Submission, UUID> {

    Optional<Submission> findByIdAndTenantId(UUID id, UUID tenantId);

    List<Submission> findByTenantIdOrderByReceivedAtDesc(UUID tenantId);

    List<Submission> findByTenantIdAndCampaignIdIsNullOrderByReceivedAtDesc(UUID tenantId);

    @Query("SELECT s FROM Submission s LEFT JOIN ScoringResult sr ON s.currentScoreId = sr.id " +
           "WHERE s.campaignId = :campaignId " +
           "ORDER BY COALESCE(sr.scoreValue, 0) DESC, s.receivedAt DESC")
    List<Submission> findByCampaignIdOrderByMatchScoreDesc(@Param("campaignId") UUID campaignId);

    @Query("SELECT COUNT(s) FROM Submission s WHERE s.campaignId = :campaignId AND s.shortlistTier = :shortlistTier AND s.pipelineStage = 'SHORTLISTED'")
    long countByCampaignIdAndShortlistTier(@Param("campaignId") UUID campaignId, @Param("shortlistTier") String shortlistTier);

    long countByTenantId(UUID tenantId);

    long countByTenantIdAndProcessingStatus(UUID tenantId, ProcessingStatus status);

    long countByTenantIdAndReceivedAtAfter(UUID tenantId, Instant start);

    long countByTenantIdAndCampaignIdAndReceivedAtAfter(UUID tenantId, UUID campaignId, Instant start);

    @Query("SELECT s.state, COUNT(s) FROM Submission s WHERE s.tenantId = :tenantId AND s.state IS NOT NULL GROUP BY s.state")
    List<Object[]> countByState(@Param("tenantId") UUID tenantId);

    @Query("SELECT s.campaignId, COUNT(s) FROM Submission s WHERE s.tenantId = :tenantId AND s.campaignId IS NOT NULL GROUP BY s.campaignId")
    List<Object[]> countByCampaign(@Param("tenantId") UUID tenantId);
}
