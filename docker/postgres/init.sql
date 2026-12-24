-- =============================================================================
-- Accounting Multi-Tenant SaaS — PostgreSQL 16 Initialization Script
-- Creates application & test databases + restricted NOBYPASSRLS application role
-- =============================================================================

CREATE DATABASE accounting;
CREATE DATABASE accounting_test;

CREATE ROLE accounting_app WITH
    LOGIN
    PASSWORD 'accounting_app_secret'
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOBYPASSRLS;

GRANT CONNECT ON DATABASE accounting TO accounting_app;
GRANT CONNECT ON DATABASE accounting_test TO accounting_app;

\connect accounting

GRANT USAGE ON SCHEMA public TO accounting_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO accounting_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO accounting_app;

\connect accounting_test

GRANT USAGE ON SCHEMA public TO accounting_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO accounting_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO accounting_app;
