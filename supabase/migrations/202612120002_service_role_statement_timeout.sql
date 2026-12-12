-- Nightly backups of organisations with data failed every day: build_scheduled_backup_export runs through the API as
-- service_role, which inherited the API's 8 s statement timeout, and the export (audit trail included) takes longer.
-- service_role is used only by the server; 55 s stays under the backup route's 60 s maxDuration.
alter role service_role set statement_timeout = '55s';
notify pgrst, 'reload config';
