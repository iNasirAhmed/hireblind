package com.hireblind.campaign.repository;

import com.hireblind.campaign.entity.Campaign;
import com.hireblind.campaign.entity.CampaignStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CampaignRepository extends JpaRepository<Campaign, UUID> {

    Optional<Campaign> findByIdAndTenantId(UUID id, UUID tenantId);

    List<Campaign> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);

    List<Campaign> findByTenantIdAndStatusOrderByCreatedAtDesc(UUID tenantId, CampaignStatus status);

    Optional<Campaign> findByPublicSlugAndStatus(String publicSlug, CampaignStatus status);

    boolean existsByPublicSlug(String publicSlug);

    long countByTenantId(UUID tenantId);

    long countByTenantIdAndStatus(UUID tenantId, CampaignStatus status);
}
