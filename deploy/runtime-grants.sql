-- Run as the schema owner after migrations. Change this role if provisioned with another database name.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO pump2027_app;
GRANT SELECT, INSERT, UPDATE ON users, tanks, tank_nozzles, fuel_rates,
  nozzle_entries, fuel_in_entries, dip_tests, opening_stocks TO pump2027_app;
GRANT SELECT, INSERT ON audit_events, payment_collections, payment_collection_nozzles TO pump2027_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, auth_rate_limits TO pump2027_app;
-- Do not grant DELETE on business tables, UPDATE/DELETE on audit/receipt tables,
-- CREATE on schemas, ownership, superuser, CREATEDB or CREATEROLE to the runtime account.
