package com.apriori.estimator.repository;

import com.apriori.estimator.model.DatasetFeatures;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface DatasetFeaturesRepository extends JpaRepository<DatasetFeatures, Long> {
    Optional<DatasetFeatures> findByDatasetId(Long datasetId);
}
