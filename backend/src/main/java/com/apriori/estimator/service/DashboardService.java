package com.apriori.estimator.service;

import com.apriori.estimator.model.*;
import com.apriori.estimator.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class DashboardService {

    private final DatasetRepository datasetRepository;
    private final DatasetFeaturesRepository featuresRepository;
    private final ExperimentRepository experimentRepository;
    private final ModelPredictionRepository predictionRepository;
    private final AprioriResultRepository aprioriResultRepository;
    private final ModelEvaluationService modelEvaluationService;
    private final ExperimentService experimentService;

    public DashboardService(
            DatasetRepository datasetRepository,
            DatasetFeaturesRepository featuresRepository,
            ExperimentRepository experimentRepository,
            ModelPredictionRepository predictionRepository,
            AprioriResultRepository aprioriResultRepository,
            ModelEvaluationService modelEvaluationService,
            ExperimentService experimentService) {
        this.datasetRepository = datasetRepository;
        this.featuresRepository = featuresRepository;
        this.experimentRepository = experimentRepository;
        this.predictionRepository = predictionRepository;
        this.aprioriResultRepository = aprioriResultRepository;
        this.modelEvaluationService = modelEvaluationService;
        this.experimentService = experimentService;
    }

    @Transactional
    public Map<String, Object> getDashboardData(Long userId) {
        List<Dataset> datasets = datasetRepository.findByUserIdOrderByUploadedAtDesc(userId);
        List<Experiment> experiments = experimentRepository.findByUserIdOrderByCreatedAtDesc(userId);

        long totalDatasets = datasets.size();
        long totalExperiments = experiments.size();
        long executedExperiments = 0;

        double sumRuntimeError = 0.0;
        int countRuntimeError = 0;
        double sumExecTime = 0.0;

        List<Map<String, Object>> sizeVsTime = new ArrayList<>();
        List<Map<String, Object>> predVsActualRuntime = new ArrayList<>();
        List<Map<String, Object>> memoryComparison = new ArrayList<>();
        List<Map<String, Object>> recentExperiments = new ArrayList<>();

        for (int i = 0; i < experiments.size(); i++) {
            Experiment exp = experiments.get(i);
            DatasetFeatures f = featuresRepository.findByDatasetId(exp.getDataset().getId()).orElse(null);
            ModelPrediction pred = predictionRepository.findByExperimentId(exp.getId()).orElse(null);
            AprioriResult ar = aprioriResultRepository.findByExperimentId(exp.getId()).orElse(null);

            if (i < 8) {
                recentExperiments.add(experimentService.toDetailDto(exp, false));
            }

            if (ar != null) {
                executedExperiments++;
                sumExecTime += ar.getActualRuntimeMs();

                if (ar.getRuntimeErrorPct() != null) {
                    sumRuntimeError += ar.getRuntimeErrorPct();
                    countRuntimeError++;
                }

                Map<String, Object> svt = new LinkedHashMap<>();
                svt.put("name", exp.getName());
                svt.put("transactions", f != null ? f.getTotalTransactions() : 0);
                svt.put("minSupport", exp.getMinSupport());
                svt.put("actualRuntimeMs", ar.getActualRuntimeMs());
                svt.put("predictedRuntimeMs", pred != null ? pred.getPredictedRuntimeMs() : null);
                sizeVsTime.add(svt);

                if (pred != null) {
                    Map<String, Object> pva = new LinkedHashMap<>();
                    pva.put("name", shorten(exp.getName(), 20));
                    pva.put("fullName", exp.getName());
                    pva.put("predicted", round2(pred.getPredictedRuntimeMs()));
                    pva.put("actual", round2(ar.getActualRuntimeMs()));
                    pva.put("errorPct", ar.getRuntimeErrorPct());
                    predVsActualRuntime.add(pva);

                    Map<String, Object> mem = new LinkedHashMap<>();
                    mem.put("name", shorten(exp.getName(), 20));
                    mem.put("predictedMb", round4(pred.getPredictedMemoryMb()));
                    mem.put("actualMb", round4(ar.getActualMemoryPeakMb()));
                    mem.put("errorPct", ar.getMemoryErrorPct());
                    memoryComparison.add(mem);
                }
            }
        }

        sizeVsTime.sort(Comparator.comparingInt(m -> (int) m.get("transactions")));

        // Dataset stats summary
        List<Map<String, Object>> datasetStats = new ArrayList<>();
        for (Dataset d : datasets) {
            DatasetFeatures f = featuresRepository.findByDatasetId(d.getId()).orElse(null);
            Map<String, Object> dsMap = new LinkedHashMap<>();
            dsMap.put("id", d.getId());
            dsMap.put("name", d.getName());
            dsMap.put("formatType", d.getFormatType());
            dsMap.put("transactions", f != null ? f.getTotalTransactions() : 0);
            dsMap.put("uniqueItems", f != null ? f.getUniqueItems() : 0);
            dsMap.put("density", f != null ? f.getDensity() : 0.0);
            dsMap.put("avgLength", f != null ? f.getAvgTransactionLength() : 0.0);
            datasetStats.add(dsMap);
        }

        Map<String, Object> modelPerf = null;
        try {
            modelPerf = modelEvaluationService.getPerformanceSummary();
        } catch (Exception ignored) {}

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalDatasets", totalDatasets);
        summary.put("totalExperiments", totalExperiments);
        summary.put("executedExperiments", executedExperiments);
        summary.put("avgPredictionErrorPct", countRuntimeError > 0 ? round2(sumRuntimeError / countRuntimeError) : null);
        summary.put("avgExecutionTimeMs", executedExperiments > 0 ? round2(sumExecTime / executedExperiments) : null);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("summary", summary);
        out.put("recentExperiments", recentExperiments);
        out.put("datasetStats", datasetStats);
        out.put("sizeVsTimeChart", sizeVsTime);
        out.put("predictedVsActualChart", predVsActualRuntime);
        out.put("memoryComparisonChart", memoryComparison);
        out.put("modelPerformance", modelPerf);
        return out;
    }

    private String shorten(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private double round4(double v) {
        return Math.round(v * 10000.0) / 10000.0;
    }
}
