-- V55: Link setup_job_photo to a specific time-log activity
-- FK omitted: app DB user lacks REFERENCES permission
ALTER TABLE setup_job_photo ADD time_log_id BIGINT NULL;
CREATE INDEX IX_sjp_log ON setup_job_photo(time_log_id);
