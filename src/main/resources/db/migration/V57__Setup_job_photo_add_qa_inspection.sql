ALTER TABLE setup_job_photo ADD qa_inspection_id BIGINT NULL;
CREATE INDEX IX_sjp_qa ON setup_job_photo(qa_inspection_id);
