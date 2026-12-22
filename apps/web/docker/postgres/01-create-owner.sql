-- Runs once, the first time the local database container starts.
--
-- arcurate_owner runs migrations and owns the tables. It is deliberately not a
-- superuser, so local PostgreSQL behaves like Neon and Cloud SQL. CREATEROLE
-- lets the migration script create arcurate_app, the user the app connects as.
CREATE ROLE arcurate_owner LOGIN CREATEROLE PASSWORD 'local_owner_only';
CREATE DATABASE arcurate OWNER arcurate_owner;
-- A second database, so running the tests never wipes your local data.
CREATE DATABASE arcurate_test OWNER arcurate_owner;
