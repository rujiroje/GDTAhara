-- V58: Add ACCEPTED state + timer fields to setup_qa_inspection
--      Add qa_reject_reason_master table with seed data

ALTER TABLE setup_qa_inspection ADD accepted_at           DATETIME2      NULL;
ALTER TABLE setup_qa_inspection ADD accepted_by_username  NVARCHAR(100)  NULL;
ALTER TABLE setup_qa_inspection ADD duration_seconds      INT            NULL;
ALTER TABLE setup_qa_inspection ADD reject_reason_category NVARCHAR(50)  NULL;

-- QA reject reason master (admin-manageable dropdown for fail category)
CREATE TABLE qa_reject_reason_master (
    code        NVARCHAR(50)   NOT NULL PRIMARY KEY,
    name_th     NVARCHAR(200)  NOT NULL,
    name_en     NVARCHAR(200)  NOT NULL,
    category    NVARCHAR(50)   NOT NULL,
    sort_order  INT            NOT NULL DEFAULT 0,
    is_active   BIT            NOT NULL DEFAULT 1
);

INSERT INTO qa_reject_reason_master (code, name_th, name_en, category, sort_order) VALUES
  ('MOLD_ALIGN',  N'Mold alignment ผิด',       'Mold alignment incorrect',      'SETUP_QUALITY', 1),
  ('DIMENSION',   N'Dimension out of spec',     'Dimension out of specification', 'SETUP_QUALITY', 2),
  ('SURFACE',     N'Surface defect',            'Surface defect',                'SETUP_QUALITY', 3),
  ('COLOR',       N'สีไม่ตรง',                  'Color mismatch',                'SETUP_QUALITY', 4),
  ('WEIGHT',      N'น้ำหนักไม่ได้',             'Weight not in tolerance',        'SETUP_QUALITY', 5),
  ('LABEL',       N'Label/marking ผิด',         'Label/marking incorrect',        'SETUP_QUALITY', 6),
  ('OTHER',       N'อื่นๆ (ระบุใน note)',       'Other (specify in note)',        'SETUP_QUALITY', 99);

CREATE INDEX IX_qrrm_category ON qa_reject_reason_master(category, is_active);
