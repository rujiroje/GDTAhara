package com.gdtahara.gdtaharabackend.controller;

import com.gdtahara.gdtaharabackend.dto.*;
import com.gdtahara.gdtaharabackend.model.MachineSetupJob;
import com.gdtahara.gdtaharabackend.model.MoldMaster;
import com.gdtahara.gdtaharabackend.model.SetupJobPhoto;
import com.gdtahara.gdtaharabackend.repository.SetupJobPhotoRepository;
import com.gdtahara.gdtaharabackend.service.MachineSetupJobService;
import com.gdtahara.gdtaharabackend.service.QaService;
import com.gdtahara.gdtaharabackend.service.SetupTimeLogService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/setup-jobs")
@PreAuthorize("hasAnyRole('Technician','Production Control','DataAdmin','ADMIN','Shift Leader')")
@Tag(name = "Machine Setup Job", description = "Setup job lifecycle — scan, assign, start, complete, skip + time log")
public class MachineSetupJobController {

    private static final Logger logger = LoggerFactory.getLogger(MachineSetupJobController.class);

    private final MachineSetupJobService machineSetupJobService;
    private final SetupTimeLogService setupTimeLogService;
    private final SetupJobPhotoRepository setupJobPhotoRepository;
    private final QaService qaService;

    public MachineSetupJobController(MachineSetupJobService machineSetupJobService,
                                     SetupTimeLogService setupTimeLogService,
                                     SetupJobPhotoRepository setupJobPhotoRepository,
                                     QaService qaService) {
        this.machineSetupJobService = machineSetupJobService;
        this.setupTimeLogService = setupTimeLogService;
        this.setupJobPhotoRepository = setupJobPhotoRepository;
        this.qaService = qaService;
    }

    // ── Job lifecycle ─────────────────────────────────────────────────────────

    @PostMapping("/scan")
    @PreAuthorize("hasAnyRole('Production Control','DataAdmin')")
    public ResponseEntity<List<SetupJobResponse>> scan(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        logger.info("Scan setup jobs {} to {}", from, to);
        List<MachineSetupJob> jobs = machineSetupJobService.scanAndCreateSetupJobs(from, to);
        return ResponseEntity.ok(jobs.stream().map(SetupJobResponse::from).toList());
    }

    @PutMapping("/{id}/assign")
    public ResponseEntity<SetupJobResponse> assign(
            @PathVariable Long id, @Valid @RequestBody AssignTechnicianRequest req, Principal principal) {
        MachineSetupJob job = machineSetupJobService.assignTechnician(
                id, req.getTechnicianUserId(), principal.getName());
        return ResponseEntity.ok(SetupJobResponse.from(job));
    }

    @PutMapping("/{id}/start")
    public ResponseEntity<SetupJobResponse> start(@PathVariable Long id,
                                                   @RequestParam(required = false) String moldCode,
                                                   Principal principal) {
        MachineSetupJob job = machineSetupJobService.startSetup(id, principal.getName(), moldCode);
        return ResponseEntity.ok(SetupJobResponse.from(job));
    }

    @PutMapping("/{id}/complete")
    public ResponseEntity<SetupJobResponse> complete(
            @PathVariable Long id, @RequestBody CompleteSetupRequest req, Principal principal) {
        if (setupTimeLogService.hasRunningLogs(id)) {
            throw new IllegalStateException(
                    "มี Activity ที่ยังไม่สิ้นสุด — กรุณากด 'จบ' ก่อน หรือใช้ 'จบทั้งหมด' แล้วจึงกดเสร็จสิ้น");
        }
        MachineSetupJob job = machineSetupJobService.completeSetup(
                id, req.isMoldChanged(), req.getMoldCodeFrom(), req.getMoldCodeTo(),
                req.isTempAdjusted(), req.isCycleAdjusted(), req.isBlowPinAligned(),
                req.isFpiPassed(), req.getNotes(), principal.getName());
        return ResponseEntity.ok(SetupJobResponse.from(job));
    }

    @PutMapping("/{id}/skip")
    public ResponseEntity<SetupJobResponse> skip(
            @PathVariable Long id, @Valid @RequestBody SkipSetupRequest req, Principal principal) {
        MachineSetupJob job = machineSetupJobService.skipSetup(
                id, req.getSkipReason(), principal.getName());
        return ResponseEntity.ok(SetupJobResponse.from(job));
    }

    @GetMapping("/technician/{userId}/pending")
    public ResponseEntity<List<SetupJobResponse>> pendingForTechnician(@PathVariable Long userId) {
        return ResponseEntity.ok(machineSetupJobService.getPendingJobsForTechnician(userId).stream()
                .map(SetupJobResponse::from).toList());
    }

    @GetMapping("/pending")
    @PreAuthorize("hasAnyRole('Technician','Production Control','DataAdmin','ADMIN','Shift Leader')")
    public ResponseEntity<List<SetupJobResponse>> allPending() {
        return ResponseEntity.ok(machineSetupJobService.getAllPendingJobs().stream()
                .map(SetupJobResponse::from).toList());
    }

    @GetMapping("/molds")
    public ResponseEntity<List<MoldMaster>> getMolds(
            @RequestParam(required = false) String machineType,
            @RequestParam(required = false) Long productId) {
        return ResponseEntity.ok(machineSetupJobService.getActiveMolds(machineType, productId));
    }

    @GetMapping("/{jobId}/current-mold")
    public ResponseEntity<Object> getCurrentMold(@PathVariable Long jobId) {
        Optional<MoldMaster> mold = machineSetupJobService.getCurrentMoldForJob(jobId);
        if (mold.isEmpty()) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(Map.of(
                "moldCode", mold.get().getMoldCode(),
                "moldName", mold.get().getMoldName()
        ));
    }

    @GetMapping("/plan/{planId}")
    public ResponseEntity<SetupJobResponse> byPlan(@PathVariable Long planId) {
        MachineSetupJob job = machineSetupJobService.getJobForPlan(planId)
                .orElseThrow(() -> new EntityNotFoundException("No active setup job for plan: " + planId));
        return ResponseEntity.ok(SetupJobResponse.from(job));
    }

    // ── Time Log endpoints ────────────────────────────────────────────────────

    @GetMapping("/{id}/time-logs")
    public ResponseEntity<List<SetupTimeLogDto>> getTimeLogs(@PathVariable Long id) {
        return ResponseEntity.ok(setupTimeLogService.getTimeLogs(id));
    }

    @PostMapping("/{id}/time-logs")
    public ResponseEntity<SetupTimeLogDto> startLog(
            @PathVariable Long id,
            @RequestBody SetupTimeLogRequest req,
            Principal principal) {
        return ResponseEntity.ok(setupTimeLogService.startLog(id, req, principal.getName()));
    }

    @PutMapping("/{id}/time-logs/{logId}/end")
    public ResponseEntity<SetupTimeLogDto> endLog(
            @PathVariable Long id,
            @PathVariable Long logId,
            Principal principal) {
        return ResponseEntity.ok(setupTimeLogService.endLog(id, logId, principal.getName()));
    }

    @DeleteMapping("/{id}/time-logs/{logId}")
    public ResponseEntity<Void> deleteLog(
            @PathVariable Long id,
            @PathVariable Long logId,
            Principal principal) {
        setupTimeLogService.deleteLog(id, logId, principal.getName());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/time-logs/{logId}")
    public ResponseEntity<SetupTimeLogDto> updateLogDescription(
            @PathVariable Long id,
            @PathVariable Long logId,
            @RequestBody Map<String, String> body,
            Principal principal) {
        String desc = body.getOrDefault("description", "");
        return ResponseEntity.ok(setupTimeLogService.updateDescription(id, logId, desc, principal.getName()));
    }

    @PutMapping("/{id}/time-logs/end-all")
    public ResponseEntity<List<SetupTimeLogDto>> endAllLogs(
            @PathVariable Long id,
            Principal principal) {
        return ResponseEntity.ok(setupTimeLogService.endAllRunningLogs(id, principal.getName()));
    }

    // ── Setup Job Photo ───────────────────────────────────────────────────────

    private static final String SETUP_PHOTO_DIR = "uploads/setup-photos";

    @GetMapping("/{jobId}/photos")
    public ResponseEntity<List<Map<String, Object>>> listJobPhotos(@PathVariable Long jobId) {
        List<Map<String, Object>> result = setupJobPhotoRepository
                .findByJobIdOrderByUploadedAtAsc(jobId)
                .stream()
                .map(p -> {
                    Map<String, Object> m = new java.util.LinkedHashMap<>();
                    m.put("id", p.getId());
                    m.put("filename", p.getFilename());
                    m.put("url", "/api/setup-checklist/photos/" + p.getFilename());
                    m.put("uploadedBy", p.getUploadedBy());
                    m.put("uploadedAt", p.getUploadedAt().toString());
                    m.put("timeLogId", p.getTimeLogId());
                    m.put("qaInspectionId", p.getQaInspectionId());
                    return m;
                })
                .toList();
        return ResponseEntity.ok(result);
    }

    @PostMapping("/{jobId}/photos")
    @PreAuthorize("hasAnyRole('Technician','Production Control','DataAdmin','ADMIN','Shift Leader','QA')")
    public ResponseEntity<Map<String, Object>> uploadJobPhoto(
            @PathVariable Long jobId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(required = false) Long timeLogId,
            @RequestParam(required = false) Long qaInspectionId,
            Principal principal) throws IOException {
        String original = file.getOriginalFilename();
        String ext = (original != null && original.contains("."))
                ? original.substring(original.lastIndexOf('.')).replaceAll("[^a-zA-Z0-9.]", "")
                : ".jpg";
        String filename = "job" + jobId + "_" + System.currentTimeMillis() + ext;
        Path dir = Paths.get(SETUP_PHOTO_DIR);
        Files.createDirectories(dir);
        Files.copy(file.getInputStream(), dir.resolve(filename), StandardCopyOption.REPLACE_EXISTING);

        SetupJobPhoto photo = new SetupJobPhoto();
        photo.setJobId(jobId);
        photo.setFilename(filename);
        photo.setUploadedBy(principal != null ? principal.getName() : "unknown");
        photo.setTimeLogId(timeLogId);
        photo.setQaInspectionId(qaInspectionId);
        SetupJobPhoto saved = setupJobPhotoRepository.save(photo);

        logger.info("Uploaded setup photo for job {} timelog {} qa {}: {}", jobId, timeLogId, qaInspectionId, filename);
        Map<String, Object> resp = new java.util.LinkedHashMap<>();
        resp.put("id", saved.getId());
        resp.put("filename", filename);
        resp.put("url", "/api/setup-checklist/photos/" + filename);
        resp.put("timeLogId", timeLogId);
        resp.put("qaInspectionId", qaInspectionId);
        return ResponseEntity.ok(resp);
    }

    @DeleteMapping("/{jobId}/photos/{photoId}")
    public ResponseEntity<Void> deleteJobPhoto(
            @PathVariable Long jobId,
            @PathVariable Long photoId) {
        setupJobPhotoRepository.deleteByJobIdAndId(jobId, photoId);
        return ResponseEntity.noContent().build();
    }

    // ── Setup QA Inspection ───────────────────────────────────────────────────

    @PostMapping("/{jobId}/qa-request")
    public ResponseEntity<SetupQaInspectionDto> requestQaInspection(
            @PathVariable Long jobId,
            @RequestParam(required = false) Long timeLogId) {
        return ResponseEntity.ok(qaService.requestInspection(jobId, timeLogId));
    }

    @GetMapping("/{jobId}/qa-inspections")
    public ResponseEntity<List<SetupQaInspectionDto>> getAllQaInspections(@PathVariable Long jobId) {
        return ResponseEntity.ok(qaService.getAllInspectionsForJob(jobId));
    }

    @GetMapping("/{jobId}/qa-inspection")
    public ResponseEntity<SetupQaInspectionDto> getQaInspection(@PathVariable Long jobId) {
        return qaService.getLatestInspectionForJob(jobId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build());
    }
}
