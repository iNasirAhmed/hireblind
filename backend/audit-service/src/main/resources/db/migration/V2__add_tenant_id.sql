-- V2: Tenant isolation for the audit trail.
-- Events recorded before this migration have no tenant and are not visible to any tenant.

ALTER TABLE audit_events ADD COLUMN tenant_id UUID;

CREATE INDEX idx_audit_tenant_time ON audit_events (tenant_id, timestamp DESC);
