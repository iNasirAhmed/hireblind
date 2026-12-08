-- V5: Tenant isolation for campaigns.
--
-- Campaigns created before this migration have no tenant and are therefore not visible to
-- any tenant. Assign them explicitly if they need to be kept, e.g.:
--   UPDATE campaigns SET tenant_id = '<tenant-uuid>' WHERE owner_user_id = '<user-uuid>';

ALTER TABLE campaigns DROP COLUMN IF EXISTS organization_id;
ALTER TABLE campaigns ADD COLUMN tenant_id UUID;

CREATE INDEX idx_campaigns_tenant_status ON campaigns (tenant_id, status);
CREATE INDEX idx_campaigns_tenant_created ON campaigns (tenant_id, created_at DESC);
