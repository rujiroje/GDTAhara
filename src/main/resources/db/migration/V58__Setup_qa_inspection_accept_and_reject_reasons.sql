-- V58: Add ACCEPTED state + timer fields to setup_qa_inspection
--      Add qa_reject_reason_master table with seed data
--      Written idempotent (IF NOT EXISTS) for safe re-run

-- Add new columns only when they do not already exist
IF NOT EXISTS (SELECT 1 FROM sys.columns
               WHERE object_id = OBJECT_ID('setup_qa_inspection') AND name = 'accepted_at')
    ALTER TABLE setup_qa_inspection ADD accepted_at           DATETIME2      NULL;

IF NOT EXISTS (SELECT 1 FROM sys.columns
               WHERE object_id = OBJECT_ID('setup_qa_inspection') AND name = 'accepted_by_username')
    ALTER TABLE setup_qa_inspection ADD accepted_by_username  NVARCHAR(100)  NULL;

IF NOT EXISTS (SELECT 1 FROM sys.columns
               WHERE object_id = OBJECT_ID('setup_qa_inspection') AND name = 'duration_seconds')
    ALTER TABLE setup_qa_inspection ADD duration_seconds      INT            NULL;

IF NOT EXISTS (SELECT 1 FROM sys.columns
               WHERE object_id = OBJECT_ID('setup_qa_inspection') AND name = 'reject_reason_category')
    ALTER TABLE setup_qa_inspection ADD reject_reason_category NVARCHAR(50)  NULL;

-- QA reject reason master table
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE type = 'U' AND name = 'qa_reject_reason_master')
BEGIN
    CREATE TABLE qa_reject_reason_master (
        code        NVARCHAR(50)   NOT NULL PRIMARY KEY,
        name_th     NVARCHAR(200)  NOT NULL,
        name_en     NVARCHAR(200)  NOT NULL,
        category    NVARCHAR(50)   NOT NULL,
        sort_order  INT            NOT NULL DEFAULT 0,
        is_active   BIT            NOT NULL DEFAULT 1
    );

    CREATE INDEX IX_qrrm_category ON qa_reject_reason_master(category, is_active);
END;

-- Seed default reject reasons (insert only if row does not exist)
IF NOT EXISTS (SELECT 1 FROM qa_reject_reason_master WHERE code = 'MOLD_ALIGN')
    INSERT INTO qa_reject_reason_master (code, name_th, name_en, category, sort_order) VALUES
        ('MOLD_ALIGN', N'Mold alignment ผิด', 'Mold alignment incorrect', 'SETUP_QUALITY', 1);

IF NOT EXISTS (SELECT 1 FROM qa_reject_reason_master WHERE code = 'DIMENSION')
    INSERT INTO qa_reject_reason_master (code, name_th, name_en, category, sort_order) VALUES
        ('DIMENSION', N'Dimension out of spec', 'Dimension out of specification', 'SETUP_QUALITY', 2);

IF NOT EXISTS (SELECT 1 FROM qa_reject_reason_master WHERE code = 'SURFACE')
    INSERT INTO qa_reject_reason_master (code, name_th, name_en, category, sort_order) VALUES
        ('SURFACE', N'Surface defect', 'Surface defect', 'SETUP_QUALITY', 3);

IF NOT EXISTS (SELECT 1 FROM qa_reject_reason_master WHERE code = 'COLOR')
    INSERT INTO qa_reject_reason_master (code, name_th, name_en, category, sort_order) VALUES
        ('COLOR', N'สีไม่ตรง', 'Color mismatch', 'SETUP_QUALITY', 4);

IF NOT EXISTS (SELECT 1 FROM qa_reject_reason_master WHERE code = 'WEIGHT')
    INSERT INTO qa_reject_reason_master (code, name_th, name_en, category, sort_order) VALUES
        ('WEIGHT', N'น้ำหนักไม่ได้', 'Weight not in tolerance', 'SETUP_QUALITY', 5);

IF NOT EXISTS (SELECT 1 FROM qa_reject_reason_master WHERE code = 'LABEL')
    INSERT INTO qa_reject_reason_master (code, name_th, name_en, category, sort_order) VALUES
        ('LABEL', N'Label/marking ผิด', 'Label/marking incorrect', 'SETUP_QUALITY', 6);

IF NOT EXISTS (SELECT 1 FROM qa_reject_reason_master WHERE code = 'OTHER')
    INSERT INTO qa_reject_reason_master (code, name_th, name_en, category, sort_order) VALUES
        ('OTHER', N'อื่นๆ (ระบุใน note)', 'Other (specify in note)', 'SETUP_QUALITY', 99);
