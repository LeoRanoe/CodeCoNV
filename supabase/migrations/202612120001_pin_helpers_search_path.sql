-- Security advisor 0011: pin the search_path of the two PIN helpers. They only use built-in operators.
alter function app_private.pin_role_allowed(text) set search_path = pg_catalog;
alter function app_private.check_pin(text) set search_path = pg_catalog;
