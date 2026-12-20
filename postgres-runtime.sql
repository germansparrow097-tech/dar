-- Run once as the schema owner after installing postgres.sql.
-- Assign the login password separately via secure provisioning.
CREATE ROLE dar_runtime LOGIN NOCREATEDB NOCREATEROLE NOINHERIT CONNECTION LIMIT 10;
GRANT USAGE ON SCHEMA dar_app TO dar_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA dar_app TO dar_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dar_app TO dar_runtime;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA dar_app FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA dar_app TO dar_runtime;
