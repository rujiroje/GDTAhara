-- V53: Add planned_mold_code to machine_setup_job
-- TC selects mold at START of setup (not only at completion)
IF COL_LENGTH('machine_setup_job', 'planned_mold_code') IS NULL
    ALTER TABLE machine_setup_job ADD planned_mold_code NVARCHAR(100) NULL;
