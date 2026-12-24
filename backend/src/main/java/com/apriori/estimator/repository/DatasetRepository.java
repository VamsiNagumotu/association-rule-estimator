package com.apriori.estimator.repository;

import com.apriori.estimator.model.Dataset;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface DatasetRepository extends JpaRepository<Dataset, Long> {
    List<Dataset> findByUserIdOrderByUploadedAtDesc(Long userId);
    Optional<Dataset> findByIdAndUserId(Long id, Long userId);
    long countByUserId(Long userId);
}
