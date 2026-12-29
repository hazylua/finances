-- Runs once, when the Postgres volume is first created. Integration tests use finances_test and
-- Playwright uses finances_e2e; both are rebuilt from the migrations on every run.
create database finances_test owner finances;
create database finances_e2e owner finances;
