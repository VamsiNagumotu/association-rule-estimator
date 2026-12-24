package com.apriori.estimator.repository;

import com.apriori.estimator.model.AssociationRule;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AssociationRuleRepository extends JpaRepository<AssociationRule, Long> {
    List<AssociationRule> findByExperimentIdOrderByLiftDesc(Long experimentId);
    void deleteByExperimentId(Long experimentId);
}
