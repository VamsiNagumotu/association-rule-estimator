package com.apriori.estimator.repository;

import com.apriori.estimator.model.ModelPrediction;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ModelPredictionRepository extends JpaRepository<ModelPrediction, Long> {
    Optional<ModelPrediction> findByExperimentId(Long experimentId);
}
