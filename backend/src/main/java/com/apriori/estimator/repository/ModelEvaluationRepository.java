package com.apriori.estimator.repository;

import com.apriori.estimator.model.ModelEvaluation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ModelEvaluationRepository extends JpaRepository<ModelEvaluation, Long> {
    List<ModelEvaluation> findAllByOrderByTrainedAtDesc();
    List<ModelEvaluation> findByModelVersionOrderByTargetNameAscModelNameAsc(String modelVersion);
}
