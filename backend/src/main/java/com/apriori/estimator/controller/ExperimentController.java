package com.apriori.estimator.controller;

import com.apriori.estimator.service.ExperimentService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/experiments")
public class ExperimentController {

    private final ExperimentService experimentService;

    public ExperimentController(ExperimentService experimentService) {
        this.experimentService = experimentService;
    }

    public record CreateExperimentRequest(
            @NotNull(message = "datasetId is required.") Long datasetId,
            String name,
            @NotNull @DecimalMin("0.001") @DecimalMax("1.0") Double minSupport,
            @NotNull @DecimalMin("0.01") @DecimalMax("1.0") Double minConfidence,
            String selectedModel,
            String notes
    ) {}

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(
            Authentication auth,
            @Valid @RequestBody CreateExperimentRequest req) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(experimentService.createExperiment(
                        userId, req.datasetId(), req.name(),
                        req.minSupport(), req.minConfidence(), req.selectedModel(), req.notes()));
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> list(Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(experimentService.listExperiments(userId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> get(
            Authentication auth,
            @PathVariable Long id,
            @RequestParam(defaultValue = "true") boolean includeRules) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(experimentService.getExperiment(userId, id, includeRules));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        Long userId = (Long) auth.getPrincipal();
        experimentService.deleteExperiment(userId, id);
        return ResponseEntity.noContent().build();
    }
}
