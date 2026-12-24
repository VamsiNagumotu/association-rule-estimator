package com.apriori.estimator.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "model_predictions")
public class ModelPrediction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "experiment_id", nullable = false, unique = true)
    private Experiment experiment;

    @Column(name = "model_name", nullable = false, length = 80)
    private String modelName;

    @Column(name = "model_version", length = 40)
    private String modelVersion;

    @Column(name = "predicted_runtime_ms", nullable = false)
    private Double predictedRuntimeMs;

    @Column(name = "predicted_memory_mb", nullable = false)
    private Double predictedMemoryMb;

    @Column(name = "predicted_candidates", nullable = false)
    private Double predictedCandidates;

    @Column(name = "predicted_frequent_itemsets", nullable = false)
    private Double predictedFrequentItemsets;

    @Column(name = "training_samples_used", nullable = false)
    private Integer trainingSamplesUsed = 0;

    @Column(name = "is_low_confidence", nullable = false)
    private Boolean isLowConfidence = false;

    @Column(name = "warning_message", columnDefinition = "TEXT")
    private String warningMessage;

    @Column(name = "feature_snapshot_json", columnDefinition = "LONGTEXT")
    private String featureSnapshotJson;

    @Column(name = "all_models_json", columnDefinition = "LONGTEXT")
    private String allModelsJson;

    @Column(name = "predicted_at", nullable = false)
    private LocalDateTime predictedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        predictedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Experiment getExperiment() { return experiment; }
    public void setExperiment(Experiment experiment) { this.experiment = experiment; }
    public String getModelName() { return modelName; }
    public void setModelName(String modelName) { this.modelName = modelName; }
    public String getModelVersion() { return modelVersion; }
    public void setModelVersion(String modelVersion) { this.modelVersion = modelVersion; }
    public Double getPredictedRuntimeMs() { return predictedRuntimeMs; }
    public void setPredictedRuntimeMs(Double predictedRuntimeMs) { this.predictedRuntimeMs = predictedRuntimeMs; }
    public Double getPredictedMemoryMb() { return predictedMemoryMb; }
    public void setPredictedMemoryMb(Double predictedMemoryMb) { this.predictedMemoryMb = predictedMemoryMb; }
    public Double getPredictedCandidates() { return predictedCandidates; }
    public void setPredictedCandidates(Double predictedCandidates) { this.predictedCandidates = predictedCandidates; }
    public Double getPredictedFrequentItemsets() { return predictedFrequentItemsets; }
    public void setPredictedFrequentItemsets(Double predictedFrequentItemsets) { this.predictedFrequentItemsets = predictedFrequentItemsets; }
    public Integer getTrainingSamplesUsed() { return trainingSamplesUsed; }
    public void setTrainingSamplesUsed(Integer trainingSamplesUsed) { this.trainingSamplesUsed = trainingSamplesUsed; }
    public Boolean getIsLowConfidence() { return isLowConfidence; }
    public void setIsLowConfidence(Boolean isLowConfidence) { this.isLowConfidence = isLowConfidence; }
    public String getWarningMessage() { return warningMessage; }
    public void setWarningMessage(String warningMessage) { this.warningMessage = warningMessage; }
    public String getFeatureSnapshotJson() { return featureSnapshotJson; }
    public void setFeatureSnapshotJson(String featureSnapshotJson) { this.featureSnapshotJson = featureSnapshotJson; }
    public String getAllModelsJson() { return allModelsJson; }
    public void setAllModelsJson(String allModelsJson) { this.allModelsJson = allModelsJson; }
    public LocalDateTime getPredictedAt() { return predictedAt; }
}
