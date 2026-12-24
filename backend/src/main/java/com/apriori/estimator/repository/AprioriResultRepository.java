package com.apriori.estimator.repository;

import com.apriori.estimator.model.AprioriResult;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface AprioriResultRepository extends JpaRepository<AprioriResult, Long> {
    Optional<AprioriResult> findByExperimentId(Long experimentId);
}
