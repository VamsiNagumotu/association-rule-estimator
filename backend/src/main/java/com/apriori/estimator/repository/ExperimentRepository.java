package com.apriori.estimator.repository;

import com.apriori.estimator.model.Experiment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ExperimentRepository extends JpaRepository<Experiment, Long> {
    List<Experiment> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<Experiment> findByIdAndUserId(Long id, Long userId);
    long countByUserId(Long userId);
    long countByUserIdAndStatus(Long userId, String status);
}
