package com.gdtahara.gdtaharabackend.model;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@Entity
@Table(name = "setup_qa_inspection")
public class SetupQaInspection {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "job_id", nullable = false)
    private Long jobId;

    @Column(name = "time_log_id")
    private Long timeLogId;

    @Column(nullable = false, length = 20)
    private String status = "PENDING"; // PENDING | ACCEPTED | PASS | FAIL

    @Column(name = "fail_reasons", columnDefinition = "NVARCHAR(MAX)")
    private String failReasons; // JSON array e.g. ["Appearance","Dimension"]

    @Column(name = "reject_reason_category", length = 50)
    private String rejectReasonCategory; // FK to qa_reject_reason_master.code

    @Column(length = 1000)
    private String notes;

    @Column(name = "requested_at", nullable = false)
    private LocalDateTime requestedAt = LocalDateTime.now();

    @Column(name = "accepted_at")
    private LocalDateTime acceptedAt;

    @Column(name = "accepted_by_username", length = 100)
    private String acceptedByUsername;

    @Column(name = "responded_at")
    private LocalDateTime respondedAt;

    @Column(name = "responded_by")
    private Long respondedBy;

    @Column(name = "duration_seconds")
    private Integer durationSeconds;
}
