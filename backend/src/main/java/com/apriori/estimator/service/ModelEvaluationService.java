package com.apriori.estimator.service;

import com.apriori.estimator.model.ModelEvaluation;
import com.apriori.estimator.repository.ModelEvaluationRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class ModelEvaluationService {

    private final ModelEvaluationRepository evaluationRepository;
    private final MlClientService mlClientService;
    private final ObjectMapper objectMapper;

    public ModelEvaluationService(
            ModelEvaluationRepository evaluationRepository,
            MlClientService mlClientService,
            ObjectMapper objectMapper) {
        this.evaluationRepository = evaluationRepository;
        this.mlClientService = mlClientService;
        this.objectMapper = objectMapper;
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Map<String, Object> getPerformanceSummary() {
        JsonNode meta = mlClientService.getModelPerformance();
        syncEvaluationsIfMissing(meta);
        try {
            return objectMapper.convertValue(meta, Map.class);
        } catch (Exception ex) {
            return Map.of("evaluations", List.of());
        }
    }

    @Transactional
    public Map<String, Object> triggerTraining() {
        JsonNode resp = mlClientService.trainModels(Map.of());
        JsonNode meta = resp.path("metadata");
        if (!meta.isMissingNode() && meta.has("evaluations")) {
            persistEvaluations(meta);
        }
        return objectMapper.convertValue(resp, Map.class);
    }

    private void syncEvaluationsIfMissing(JsonNode meta) {
        if (meta == null || !meta.has("model_version")) return;
        String version = meta.path("model_version").asText();
        List<ModelEvaluation> existing = evaluationRepository.findByModelVersionOrderByTargetNameAscModelNameAsc(version);
        if (existing.isEmpty()) {
            persistEvaluations(meta);
        }
    }

    private void persistEvaluations(JsonNode meta) {
        JsonNode evals = meta.path("evaluations");
        if (!evals.isArray()) return;
        String version = meta.path("model_version").asText("1.0");
        LocalDateTime trainedAt = LocalDateTime.now();
        try {
            trainedAt = OffsetDateTime.parse(meta.path("trained_at").asText()).toLocalDateTime();
        } catch (Exception ignored) {}

        List<ModelEvaluation> rows = new ArrayList<>();
        for (JsonNode ev : evals) {
            ModelEvaluation entity = new ModelEvaluation();
            entity.setModelName(ev.path("model_name").asText());
            entity.setTargetName(ev.path("target_name").asText());
            entity.setMae(ev.path("mae").asDouble());
            entity.setRmse(ev.path("rmse").asDouble());
            entity.setR2Score(ev.path("r2_score").asDouble());
            entity.setTrainSamples(ev.path("train_samples").asInt());
            entity.setTestSamples(ev.path("test_samples").asInt());
            entity.setDatasetCount(ev.path("dataset_count").asInt());
            entity.setModelVersion(version);
            entity.setTrainedAt(trainedAt);
            try {
                entity.setFeatureImportanceJson(objectMapper.writeValueAsString(ev.path("feature_importance")));
            } catch (Exception ignored) {}
            rows.add(entity);
        }
        evaluationRepository.saveAll(rows);
    }
}
