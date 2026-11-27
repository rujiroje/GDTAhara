package com.gdtahara.gdtaharabackend.dto;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gdtahara.gdtaharabackend.model.MachineSetupJob;
import com.gdtahara.gdtaharabackend.model.SetupQaInspection;

import java.util.ArrayList;
import java.util.List;

public record SetupQaInspectionDto(
        Long id,
        Long jobId,
        Long timeLogId,
        String status,
        List<String> failReasons,
        String rejectReasonCategory,
        String notes,
        String requestedAt,
        String acceptedAt,
        String acceptedByUsername,
        String respondedAt,
        Integer durationSeconds,
        String machineName,
        String machineType,
        String fromProduct,
        String toProduct
) {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    public static SetupQaInspectionDto from(SetupQaInspection e, MachineSetupJob job) {
        List<String> reasons = new ArrayList<>();
        if (e.getFailReasons() != null && !e.getFailReasons().isBlank()) {
            try {
                reasons = MAPPER.readValue(e.getFailReasons(),
                        MAPPER.getTypeFactory().constructCollectionType(List.class, String.class));
            } catch (Exception ignored) {}
        }
        return new SetupQaInspectionDto(
                e.getId(),
                e.getJobId(),
                e.getTimeLogId(),
                e.getStatus(),
                reasons,
                e.getRejectReasonCategory(),
                e.getNotes(),
                e.getRequestedAt() != null ? e.getRequestedAt().toString() : null,
                e.getAcceptedAt() != null ? e.getAcceptedAt().toString() : null,
                e.getAcceptedByUsername(),
                e.getRespondedAt() != null ? e.getRespondedAt().toString() : null,
                e.getDurationSeconds(),
                job != null && job.getMachine() != null ? job.getMachine().getMachineName() : null,
                job != null && job.getMachine() != null ? job.getMachine().getMachineType() : null,
                job != null && job.getFromProduct() != null ? job.getFromProduct().getProductCode() : null,
                job != null && job.getToProduct() != null ? job.getToProduct().getProductCode() : null
        );
    }
}
