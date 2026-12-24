package com.apriori.estimator.controller;

import com.apriori.estimator.service.ExperimentService;
import com.apriori.estimator.service.ModelEvaluationService;
import com.apriori.estimator.service.ReportService;
import com.apriori.estimator.service.DashboardService;
import com.apriori.estimator.service.MlClientService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AnalyticsController {

    private final ExperimentService experimentService;
    private final ModelEvaluationService modelEvaluationService;
    private final ReportService reportService;
    private final DashboardService dashboardService;
    private final MlClientService mlClientService;

    public AnalyticsController(
            ExperimentService experimentService,
            ModelEvaluationService modelEvaluationService,
            ReportService reportService,
            DashboardService dashboardService,
            MlClientService mlClientService) {
        this.experimentService = experimentService;
        this.modelEvaluationService = modelEvaluationService;
        this.reportService = reportService;
        this.dashboardService = dashboardService;
        this.mlClientService = mlClientService;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("status", "UP");
        out.put("service", "spring-boot-backend");
        out.put("mlService", mlClientService.getHealth());
        return ResponseEntity.ok(out);
    }

    @GetMapping("/dashboard")
    public ResponseEntity<Map<String, Object>> dashboard(Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(dashboardService.getDashboardData(userId));
    }

    @GetMapping("/evaluation/{experimentId}")
    public ResponseEntity<Map<String, Object>> evaluation(
            Authentication auth,
            @PathVariable Long experimentId) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(experimentService.getEvaluationComparison(userId, experimentId));
    }

    @GetMapping("/models/performance")
    public ResponseEntity<Map<String, Object>> modelPerformance() {
        return ResponseEntity.ok(modelEvaluationService.getPerformanceSummary());
    }

    @PostMapping("/models/train")
    public ResponseEntity<Map<String, Object>> trainModels() {
        return ResponseEntity.ok(modelEvaluationService.triggerTraining());
    }

    @GetMapping("/reports/{experimentId}/pdf")
    public ResponseEntity<byte[]> downloadPdf(
            Authentication auth,
            @PathVariable Long experimentId) {
        Long userId = (Long) auth.getPrincipal();
        byte[] pdf = reportService.generatePdfReport(userId, experimentId);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"apriori_experiment_" + experimentId + "_report.pdf\"")
                .body(pdf);
    }

    @GetMapping("/reports/{experimentId}/csv")
    public ResponseEntity<byte[]> downloadCsv(
            Authentication auth,
            @PathVariable Long experimentId) {
        Long userId = (Long) auth.getPrincipal();
        byte[] csv = reportService.generateCsvReport(userId, experimentId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"apriori_experiment_" + experimentId + "_report.csv\"")
                .body(csv);
    }
}
