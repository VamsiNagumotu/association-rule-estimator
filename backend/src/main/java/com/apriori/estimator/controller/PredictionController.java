package com.apriori.estimator.controller;

import com.apriori.estimator.service.ExperimentService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/predictions")
public class PredictionController {

    private final ExperimentService experimentService;

    public PredictionController(ExperimentService experimentService) {
        this.experimentService = experimentService;
    }

    public record PredictionRequest(
            Long experimentId,
            Long datasetId,
            String name,
            Double minSupport,
            Double minConfidence,
            String selectedModel
    ) {}

    @PostMapping
    public ResponseEntity<Map<String, Object>> predict(
            Authentication auth,
            @RequestBody PredictionRequest req) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(experimentService.runPrediction(
                userId,
                req.experimentId(),
                req.datasetId(),
                req.name(),
                req.minSupport(),
                req.minConfidence(),
                req.selectedModel()));
    }

    @GetMapping("/{experimentId}")
    public ResponseEntity<Map<String, Object>> getPrediction(
            Authentication auth,
            @PathVariable Long experimentId) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(experimentService.getPredictionByExperiment(userId, experimentId));
    }
}
