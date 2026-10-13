-- S1.2 identity privileges (S1-contracts §2). Tables come from 0003_identity and are owned by migrator.
-- app_public gets nothing here: it never reads identity data.
GRANT USAGE ON SCHEMA public TO app_staff, app_worker;
--> statement-breakpoint
REVOKE ALL ON TABLE users, sessions, accounts, verifications FROM PUBLIC;
--> statement-breakpoint
-- Better Auth (apps/staff) creates and updates users on sign-in. Users are never deleted, only deactivated.
GRANT SELECT, INSERT, UPDATE ON TABLE users TO app_staff;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE sessions, accounts, verifications TO app_staff;
--> statement-breakpoint
-- roles.sync: reads users and writes only the role columns; ends sessions of users removed from the app.
GRANT SELECT ON TABLE users TO app_worker;
--> statement-breakpoint
GRANT UPDATE (roles, active, roles_synced_at) ON TABLE users TO app_worker;
--> statement-breakpoint
GRANT SELECT, DELETE ON TABLE sessions TO app_worker;
