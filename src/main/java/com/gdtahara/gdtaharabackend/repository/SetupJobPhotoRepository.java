package com.gdtahara.gdtaharabackend.repository;

import com.gdtahara.gdtaharabackend.model.SetupJobPhoto;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Repository
public interface SetupJobPhotoRepository extends JpaRepository<SetupJobPhoto, Long> {
    List<SetupJobPhoto> findByJobIdOrderByUploadedAtAsc(Long jobId);
    @Transactional
    void deleteByJobIdAndId(Long jobId, Long id);
}
