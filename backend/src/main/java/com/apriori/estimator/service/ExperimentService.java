package com.apriori.estimator.service;

import com.apriori.estimator.exception.ApiException;
import com.apriori.estimator.model.*;
import com.apriori.estimator.repository.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class ExperimentService {

    private final ExperimentRepository experimentRepository;
    private final DatasetFeaturesRepository featuresRepository;
    private final ModelPredictionRepository predictionRepository;
    private final AprioriResultRepository aprioriResultRepository;
    private final AssociationRuleRepository ruleRepository;
    private final AuthService authService;
    private final DatasetService datasetService;
    private final MlClientService mlClientService;
    private final ObjectMapper objectMapper;

    public ExperimentService(
            ExperimentRepository experimentRepository,
            DatasetFeaturesRepository featuresRepository,
            ModelPredictionRepository predictionRepository,
            AprioriResultRepository aprioriResultRepository,
            AssociationRuleRepository ruleRepository,
            AuthService authService,
            DatasetService datasetService,
            MlClientService mlClientService,
            ObjectMapper objectMapper) {
        this.experimentRepository = experimentRepository;
        this.featuresRepository = featuresRepository;
        this.predictionRepository = predictionRepository;
        this.aprioriResultRepository = aprioriResultRepository;
        this.ruleRepository = ruleRepository;
        this.authService = authService;
        this.datasetService = datasetService;
        this.mlClientService = mlClientService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public Map<String, Object> createExperiment(
            Long userId,
            Long datasetId,
            String name,
            double minSupport,
            double minConfidence,
            String selectedModel,
            String notes) {
        validateThresholds(minSupport, minConfidence);
        User user = authService.getRequiredUser(userId);
        Dataset dataset = datasetService.getOwnedDataset(userId, datasetId);

        Experiment exp = new Experiment();
        exp.setUser(user);
        exp.setDataset(dataset);
        exp.setName((name != null && !name.isBlank())
                ? name.trim()
                : dataset.getName() + " (sup=" + minSupport + ", conf=" + minConfidence + ")");
        exp.setMinSupport(minSupport);
        exp.setMinConfidence(minConfidence);
        exp.setSelectedModel(selectedModel != null && !selectedModel.isBlank()
                ? selectedModel.trim()
                : "Random Forest Regressor");
        exp.setStatus("CREATED");
        exp.setNotes(notes);
        exp = experimentRepository.save(exp);
        return toDetailDto(exp, false);
    }

    /**
     * Strictly pre-execution ML cost prediction stage.
     * Apriori is NOT executed here!
     */
    @Transactional
    public Map<String, Object> runPrediction(
            Long userId,
            Long experimentId,
            Long datasetId,
            String name,
            Double minSupport,
            Double minConfidence,
            String selectedModel) {
        Experiment exp;
        if (experimentId != null) {
            exp = getOwnedExperiment(userId, experimentId);
            if (minSupport != null) exp.setMinSupport(minSupport);
            if (minConfidence != null) exp.setMinConfidence(minConfidence);
            if (selectedModel != null && !selectedModel.isBlank()) exp.setSelectedModel(selectedModel.trim());
            validateThresholds(exp.getMinSupport(), exp.getMinConfidence());
        } else {
            if (datasetId == null || minSupport == null || minConfidence == null) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Provide either experimentId OR (datasetId, minSupport, minConfidence).");
            }
            validateThresholds(minSupport, minConfidence);
            User user = authService.getRequiredUser(userId);
            Dataset dataset = datasetService.getOwnedDataset(userId, datasetId);
            exp = new Experiment();
            exp.setUser(user);
            exp.setDataset(dataset);
            exp.setName((name != null && !name.isBlank())
                    ? name.trim()
                    : dataset.getName() + " — sup=" + minSupport + ", conf=" + minConfidence);
            exp.setMinSupport(minSupport);
            exp.setMinConfidence(minConfidence);
            exp.setSelectedModel(selectedModel != null && !selectedModel.isBlank()
                    ? selectedModel.trim()
                    : "Random Forest Regressor");
            exp.setStatus("CREATED");
            exp = experimentRepository.save(exp);
        }

        DatasetFeatures features = featuresRepository.findByDatasetId(exp.getDataset().getId())
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST,
                        "Dataset features are missing. Please re-upload or analyze the dataset first."));

        Map<String, Object> payload = new HashMap<>();
        payload.put("total_transactions", features.getTotalTransactions());
        payload.put("unique_items", features.getUniqueItems());
        payload.put("avg_transaction_length", features.getAvgTransactionLength());
        payload.put("max_transaction_length", features.getMaxTransactionLength());
        payload.put("density", features.getDensity());
        payload.put("min_support", exp.getMinSupport());
        payload.put("min_confidence", exp.getMinConfidence());
        payload.put("selected_model", exp.getSelectedModel());

        JsonNode predJson = mlClientService.predictCost(payload);

        ModelPrediction pred = predictionRepository.findByExperimentId(exp.getId())
                .orElseGet(ModelPrediction::new);
        pred.setExperiment(exp);
        pred.setModelName(predJson.path("model_name").asText(exp.getSelectedModel()));
        pred.setModelVersion(predJson.path("model_version").asText("1.0"));
        pred.setPredictedRuntimeMs(predJson.path("predicted_runtime_ms").asDouble(0.0));
        pred.setPredictedMemoryMb(predJson.path("predicted_memory_mb").asDouble(0.0));
        pred.setPredictedCandidates(predJson.path("predicted_candidates").asDouble(0.0));
        pred.setPredictedFrequentItemsets(predJson.path("predicted_frequent_itemsets").asDouble(0.0));
        pred.setTrainingSamplesUsed(predJson.path("training_samples_used").asInt(0));
        pred.setIsLowConfidence(predJson.path("is_low_confidence").asBoolean(false));
        pred.setWarningMessage(predJson.path("warning_message").isNull() ? null : predJson.path("warning_message").asText(null));
        pred.setFeatureSnapshotJson(writeJson(predJson.path("feature_snapshot")));
        pred.setAllModelsJson(writeJson(predJson.path("all_models_predictions")));
        predictionRepository.save(pred);

        exp.setSelectedModel(pred.getModelName());
        exp.setStatus("PREDICTED");
        exp = experimentRepository.save(exp);

        return toDetailDto(exp, false);
    }

    /**
     * Executes genuine mlxtend Apriori and computes percentage prediction errors
     * if a pre-execution prediction exists.
     */
    @Transactional
    public Map<String, Object> executeApriori(Long userId, Long experimentId) {
        Experiment exp = getOwnedExperiment(userId, experimentId);
        Dataset dataset = exp.getDataset();

        Map<String, Object> payload = new HashMap<>();
        payload.put("file_path", dataset.getStoredPath());
        payload.put("min_support", exp.getMinSupport());
        payload.put("min_confidence", exp.getMinConfidence());
        payload.put("max_rules", 500);
        payload.put("max_len", 5);

        JsonNode res = mlClientService.executeApriori(payload);

        double actualRuntime = res.path("actual_runtime_ms").asDouble(0.0);
        double encodingRuntime = res.path("encoding_runtime_ms").asDouble(0.0);
        double actualMemoryPeak = res.path("actual_memory_peak_mb").asDouble(0.0);
        double actualMemoryDelta = res.path("actual_memory_delta_mb").asDouble(0.0);
        int actualCandidates = res.path("actual_candidates").asInt(0);
        int actualFrequent = res.path("actual_frequent_itemsets").asInt(0);
        int totalRules = res.path("total_rules").asInt(0);
        int maxLen = res.path("max_itemset_length").asInt(0);

        // Compute percentage error strictly against previously stored prediction (if present)
        ModelPrediction pred = predictionRepository.findByExperimentId(exp.getId()).orElse(null);
        Double runtimeErr = null, memErr = null, candErr = null, freqErr = null;
        if (pred != null) {
            runtimeErr = calcErrorPct(actualRuntime, pred.getPredictedRuntimeMs());
            memErr = calcErrorPct(actualMemoryPeak, pred.getPredictedMemoryMb());
            candErr = calcErrorPct((double) actualCandidates, pred.getPredictedCandidates());
            freqErr = calcErrorPct((double) actualFrequent, pred.getPredictedFrequentItemsets());
        }

        AprioriResult ar = aprioriResultRepository.findByExperimentId(exp.getId())
                .orElseGet(AprioriResult::new);
        ar.setExperiment(exp);
        ar.setActualRuntimeMs(actualRuntime);
        ar.setEncodingRuntimeMs(encodingRuntime);
        ar.setActualMemoryPeakMb(actualMemoryPeak);
        ar.setActualMemoryDeltaMb(actualMemoryDelta);
        ar.setActualCandidates(actualCandidates);
        ar.setActualFrequentItemsets(actualFrequent);
        ar.setTotalRules(totalRules);
        ar.setMaxItemsetLength(maxLen);
        ar.setRuntimeErrorPct(runtimeErr);
        ar.setMemoryErrorPct(memErr);
        ar.setCandidateErrorPct(candErr);
        ar.setFrequentErrorPct(freqErr);
        ar.setHardwareInfoJson(writeJson(res.path("hardware_info")));
        ar.setMeasurementNotes(res.path("measurement_notes").asText(""));
        aprioriResultRepository.save(ar);

        // Replace association rules
        ruleRepository.deleteByExperimentId(exp.getId());
        List<AssociationRule> rulesToSave = new ArrayList<>();
        JsonNode rulesNode = res.path("rules");
        if (rulesNode.isArray()) {
            for (JsonNode r : rulesNode) {
                AssociationRule rule = new AssociationRule();
                rule.setExperiment(exp);
                rule.setAntecedents(r.path("antecedents").asText(""));
                rule.setConsequents(r.path("consequents").asText(""));
                rule.setSupport(r.path("support").asDouble(0.0));
                rule.setConfidence(r.path("confidence").asDouble(0.0));
                rule.setLift(r.path("lift").asDouble(0.0));
                rule.setLeverage(r.path("leverage").isNumber() ? r.path("leverage").asDouble() : null);
                rule.setConviction(r.path("conviction").isNumber() ? r.path("conviction").asDouble() : null);
                rulesToSave.add(rule);
            }
            ruleRepository.saveAll(rulesToSave);
        }

        exp.setStatus("EXECUTED");
        exp = experimentRepository.save(exp);

        return toDetailDto(exp, true);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listExperiments(Long userId) {
        List<Experiment> list = experimentRepository.findByUserIdOrderByCreatedAtDesc(userId);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Experiment exp : list) {
            out.add(toDetailDto(exp, false));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getExperiment(Long userId, Long experimentId, boolean includeRules) {
        Experiment exp = getOwnedExperiment(userId, experimentId);
        return toDetailDto(exp, includeRules);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getPredictionByExperiment(Long userId, Long experimentId) {
        Experiment exp = getOwnedExperiment(userId, experimentId);
        ModelPrediction pred = predictionRepository.findByExperimentId(exp.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "No prediction found for this experiment."));
        return toPredictionDto(pred);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getEvaluationComparison(Long userId, Long experimentId) {
        Experiment exp = getOwnedExperiment(userId, experimentId);
        ModelPrediction pred = predictionRepository.findByExperimentId(exp.getId()).orElse(null);
        AprioriResult ar = aprioriResultRepository.findByExperimentId(exp.getId()).orElse(null);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("experiment", toDetailDto(exp, false));
        result.put("hasPrediction", pred != null);
        result.put("hasActual", ar != null);

        if (pred != null && ar != null) {
            Map<String, Object> predMap = Map.of(
                    "predicted_runtime_ms", pred.getPredictedRuntimeMs(),
                    "predicted_memory_mb", pred.getPredictedMemoryMb(),
                    "predicted_candidates", pred.getPredictedCandidates(),
                    "predicted_frequent_itemsets", pred.getPredictedFrequentItemsets()
            );
            Map<String, Object> actMap = Map.of(
                    "actual_runtime_ms", ar.getActualRuntimeMs(),
                    "actual_memory_peak_mb", ar.getActualMemoryPeakMb(),
                    "actual_candidates", ar.getActualCandidates(),
                    "actual_frequent_itemsets", ar.getActualFrequentItemsets()
            );
            try {
                JsonNode cmp = mlClientService.compareEvaluation(predMap, actMap);
                result.put("comparison", objectMapper.treeToValue(cmp, Object.class));
            } catch (Exception ex) {
                // Fallback local calculation identical to Python formula
                Map<String, Object> fallback = new LinkedHashMap<>();
                fallback.put("runtime", metricBlock(pred.getPredictedRuntimeMs(), ar.getActualRuntimeMs(), "ms"));
                fallback.put("memory", metricBlock(pred.getPredictedMemoryMb(), ar.getActualMemoryPeakMb(), "MB"));
                fallback.put("candidates", metricBlock(pred.getPredictedCandidates(), (double) ar.getActualCandidates(), "itemsets"));
                fallback.put("frequent_itemsets", metricBlock(pred.getPredictedFrequentItemsets(), (double) ar.getActualFrequentItemsets(), "itemsets"));
                fallback.put("interpretation", "Comparison computed locally from stored prediction and Apriori measurements.");
                result.put("comparison", fallback);
            }
        }
        return result;
    }

    @Transactional
    public void deleteExperiment(Long userId, Long experimentId) {
        Experiment exp = getOwnedExperiment(userId, experimentId);
        experimentRepository.delete(exp);
    }

    public Experiment getOwnedExperiment(Long userId, Long experimentId) {
        return experimentRepository.findByIdAndUserId(experimentId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Experiment not found."));
    }

    public static Double calcErrorPct(double actual, double predicted) {
        if (Math.abs(actual) < 1e-12) {
            return Math.abs(predicted) < 1e-12 ? 0.0 : null;
        }
        return Math.round((Math.abs(actual - predicted) / Math.abs(actual)) * 10000.0) / 100.0;
    }

    private Map<String, Object> metricBlock(double pred, double act, String unit) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("predicted", pred);
        b.put("actual", act);
        b.put("difference", pred - act);
        b.put("error_pct", calcErrorPct(act, pred));
        b.put("unit", unit);
        return b;
    }

    public Map<String, Object> toDetailDto(Experiment exp, boolean includeRules) {
        Dataset ds = exp.getDataset();
        DatasetFeatures f = featuresRepository.findByDatasetId(ds.getId()).orElse(null);
        ModelPrediction pred = predictionRepository.findByExperimentId(exp.getId()).orElse(null);
        AprioriResult ar = aprioriResultRepository.findByExperimentId(exp.getId()).orElse(null);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", exp.getId());
        m.put("name", exp.getName());
        m.put("datasetId", ds.getId());
        m.put("datasetName", ds.getName());
        m.put("datasetFilename", ds.getOriginalFilename());
        m.put("totalTransactions", f != null ? f.getTotalTransactions() : null);
        m.put("uniqueItems", f != null ? f.getUniqueItems() : null);
        m.put("density", f != null ? f.getDensity() : null);
        m.put("avgTransactionLength", f != null ? f.getAvgTransactionLength() : null);
        m.put("minSupport", exp.getMinSupport());
        m.put("minConfidence", exp.getMinConfidence());
        m.put("selectedModel", exp.getSelectedModel());
        m.put("status", exp.getStatus());
        m.put("notes", exp.getNotes());
        m.put("createdAt", exp.getCreatedAt());
        m.put("updatedAt", exp.getUpdatedAt());
        m.put("prediction", pred != null ? toPredictionDto(pred) : null);
        m.put("aprioriResult", ar != null ? toAprioriDto(ar) : null);

        if (includeRules) {
            List<AssociationRule> rules = ruleRepository.findByExperimentIdOrderByLiftDesc(exp.getId());
            List<Map<String, Object>> rList = new ArrayList<>();
            for (AssociationRule r : rules) {
                Map<String, Object> rm = new LinkedHashMap<>();
                rm.put("id", r.getId());
                rm.put("antecedents", r.getAntecedents());
                rm.put("consequents", r.getConsequents());
                rm.put("support", r.getSupport());
                rm.put("confidence", r.getConfidence());
                rm.put("lift", r.getLift());
                rm.put("leverage", r.getLeverage());
                rm.put("conviction", r.getConviction());
                rList.add(rm);
            }
            m.put("rules", rList);
        }
        return m;
    }

    public Map<String, Object> toPredictionDto(ModelPrediction p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("modelName", p.getModelName());
        m.put("modelVersion", p.getModelVersion());
        m.put("predictedRuntimeMs", p.getPredictedRuntimeMs());
        m.put("predictedMemoryMb", p.getPredictedMemoryMb());
        m.put("predictedCandidates", p.getPredictedCandidates());
        m.put("predictedFrequentItemsets", p.getPredictedFrequentItemsets());
        m.put("trainingSamplesUsed", p.getTrainingSamplesUsed());
        m.put("isLowConfidence", p.getIsLowConfidence());
        m.put("warningMessage", p.getWarningMessage());
        m.put("featureSnapshot", readJson(p.getFeatureSnapshotJson()));
        m.put("allModelsPredictions", readJson(p.getAllModelsJson()));
        m.put("predictedAt", p.getPredictedAt());
        return m;
    }

    public Map<String, Object> toAprioriDto(AprioriResult a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("actualRuntimeMs", a.getActualRuntimeMs());
        m.put("encodingRuntimeMs", a.getEncodingRuntimeMs());
        m.put("actualMemoryPeakMb", a.getActualMemoryPeakMb());
        m.put("actualMemoryDeltaMb", a.getActualMemoryDeltaMb());
        m.put("actualCandidates", a.getActualCandidates());
        m.put("actualFrequentItemsets", a.getActualFrequentItemsets());
        m.put("totalRules", a.getTotalRules());
        m.put("maxItemsetLength", a.getMaxItemsetLength());
        m.put("runtimeErrorPct", a.getRuntimeErrorPct());
        m.put("memoryErrorPct", a.getMemoryErrorPct());
        m.put("candidateErrorPct", a.getCandidateErrorPct());
        m.put("frequentErrorPct", a.getFrequentErrorPct());
        m.put("hardwareInfo", readJson(a.getHardwareInfoJson()));
        m.put("measurementNotes", a.getMeasurementNotes());
        m.put("executedAt", a.getExecutedAt());
        return m;
    }

    private void validateThresholds(double minSupport, double minConfidence) {
        if (minSupport < 0.001 || minSupport > 1.0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Minimum support must be between 0.001 and 1.0.");
        }
        if (minConfidence < 0.01 || minConfidence > 1.0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Minimum confidence must be between 0.01 and 1.0.");
        }
    }

    private String writeJson(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) return null;
        try { return objectMapper.writeValueAsString(node); } catch (Exception e) { return null; }
    }

    private Object readJson(String json) {
        if (json == null || json.isBlank()) return null;
        try { return objectMapper.readValue(json, Object.class); } catch (Exception e) { return null; }
    }
}
