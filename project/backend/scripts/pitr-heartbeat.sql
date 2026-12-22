-- One-time administrator installation, in the source cluster's postgres DB.
-- psql -X -v ON_ERROR_STOP=1 -v expected_cluster=... -v operator_role=admasol_pitr -f pitr-heartbeat.sql
-- Refuse an existing schema rather than assume that its objects are safe.
\set ON_ERROR_STOP on
SELECT (current_database()='postgres'
    AND (SELECT system_identifier::text FROM pg_catalog.pg_control_system())=:'expected_cluster'
    AND NOT pg_is_in_recovery()
    AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=current_user AND rolsuper)
    AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=:'operator_role' AND rolcanlogin AND rolreplication AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole)
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname='admasol_pitr_internal')) AS install_ok \gset
\if :install_ok
BEGIN;
CREATE SCHEMA admasol_pitr_internal;
REVOKE ALL ON SCHEMA admasol_pitr_internal FROM PUBLIC;
CREATE TABLE admasol_pitr_internal.heartbeat (
 singleton smallint PRIMARY KEY CHECK (singleton=1),
 marker_id text NOT NULL,
 marked_at timestamptz NOT NULL
);
REVOKE ALL ON TABLE admasol_pitr_internal.heartbeat FROM PUBLIC;
INSERT INTO admasol_pitr_internal.heartbeat VALUES (1,'installed',clock_timestamp());
GRANT USAGE ON SCHEMA admasol_pitr_internal TO :"operator_role";
GRANT SELECT ON TABLE admasol_pitr_internal.heartbeat TO :"operator_role";
GRANT UPDATE (marker_id, marked_at) ON TABLE admasol_pitr_internal.heartbeat TO :"operator_role";
COMMIT;
\echo 'PITR_HEARTBEAT_INSTALLED'
\else
\echo 'PITR_HEARTBEAT_INSTALL_REFUSED: wrong database/cluster/role or schema already exists. No change made.'
SELECT 1/0;
\endif
