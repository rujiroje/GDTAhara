package com.gdtahara.gdtaharabackend.repository;

import com.gdtahara.gdtaharabackend.model.QaRejectReasonMaster;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface QaRejectReasonRepository extends JpaRepository<QaRejectReasonMaster, String> {
    List<QaRejectReasonMaster> findByCategoryAndIsActiveTrueOrderBySortOrderAsc(String category);
    List<QaRejectReasonMaster> findByIsActiveTrueOrderBySortOrderAsc();
}
