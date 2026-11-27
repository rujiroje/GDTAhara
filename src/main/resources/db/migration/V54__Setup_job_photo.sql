-- V54: Setup Job Photo — one row per uploaded photo per setup job
-- FK omitted: app DB user lacks REFERENCES permission on machine_setup_job
CREATE TABLE setup_job_photo (
    id              BIGINT IDENTITY(1,1) PRIMARY KEY,
    job_id          BIGINT          NOT NULL,
    filename        NVARCHAR(200)   NOT NULL,
    uploaded_by     NVARCHAR(50)    NOT NULL,
    uploaded_at     DATETIME2       NOT NULL DEFAULT SYSDATETIME()
);

CREATE INDEX IX_sjp_job ON setup_job_photo(job_id);
