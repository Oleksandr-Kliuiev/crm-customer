-- S1.2 review hardening (S1-contracts §2): column-level grants instead of table-wide ones.
-- users: apps/staff updates only what a verified sign-in (Better Auth) and the language setting write.
-- active, deactivated_at (roles.sync), entra_oid, tenant_id and created_at stay out of reach of app_staff.
REVOKE UPDATE ON TABLE users FROM app_staff;
--> statement-breakpoint
GRANT UPDATE (display_name, email, email_verified, image, roles, is_guest, roles_synced_at, last_login_at, locale, updated_at)
  ON TABLE users TO app_staff;
--> statement-breakpoint
-- audit_log: applications cannot choose occurred_at (the column default now() applies), so they cannot plant
-- back-dated entries before a purge cutoff or forward-dated ones that sort first in /admin/audit.
REVOKE INSERT ON TABLE audit_log FROM app_staff, app_worker;
--> statement-breakpoint
GRANT INSERT (id, actor_user_id, action, target_type, target_id, correlation_id, details)
  ON TABLE audit_log TO app_staff, app_worker;
