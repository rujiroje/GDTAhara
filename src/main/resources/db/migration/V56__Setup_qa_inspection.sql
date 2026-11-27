CREATE TABLE setup_qa_inspection (
    id              BIGINT IDENTITY(1,1) PRIMARY KEY,
    job_id          BIGINT         NOT NULL,
    time_log_id     BIGINT         NULL,
    status          NVARCHAR(20)   NOT NULL DEFAULT 'PENDING',
    fail_reasons    NVARCHAR(MAX)  NULL,
    notes           NVARCHAR(1000) NULL,
    requested_at    DATETIME2      NOT NULL DEFAULT SYSDATETIME(),
    responded_at    DATETIME2      NULL,
    responded_by    BIGINT         NULL
);
CREATE INDEX IX_sqi_job    ON setup_qa_inspection(job_id);
CREATE INDEX IX_sqi_status ON setup_qa_inspection(status);
