package com.apriori.estimator.controller;

import com.apriori.estimator.service.ExperimentService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/apriori")
public class AprioriController {

    private final ExperimentService experimentService;

    public AprioriController(ExperimentService experimentService) {
        this.experimentService = experimentService;
    }

    public record ExecuteRequest(
            @NotNull(message = "experimentId is required.") Long experimentId
    ) {}

    @PostMapping("/execute")
    public ResponseEntity<Map<String, Object>> execute(
            Authentication auth,
            @Valid @RequestBody ExecuteRequest req) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(experimentService.executeApriori(userId, req.experimentId()));
    }
}
