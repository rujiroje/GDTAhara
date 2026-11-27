package com.gdtahara.gdtaharabackend.repository;

import com.gdtahara.gdtaharabackend.model.SetupQaInspection;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SetupQaInspectionRepository extends JpaRepository<SetupQaInspection, Long> {
    List<SetupQaInspection> findByJobIdOrderByRequestedAtDesc(Long jobId);
    List<SetupQaInspection> findByStatusOrderByRequestedAtAsc(String status);
    List<SetupQaInspection> findByStatusInOrderByRequestedAtAsc(List<String> statuses);
    Optional<SetupQaInspection> findTopByJobIdOrderByRequestedAtDesc(Long jobId);
}
