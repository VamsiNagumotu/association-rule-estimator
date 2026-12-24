package com.apriori.estimator.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "model_evaluations")
public class ModelEvaluation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "model_name", nullable = false, length = 80)
    private String modelName;

    @Column(name = "target_name", nullable = false, length = 60)
    private String targetName;

    @Column(nullable = false)
    private Double mae;

    @Column(nullable = false)
    private Double rmse;

    @Column(name = "r2_score", nullable = false)
    private Double r2Score;

    @Column(name = "train_samples", nullable = false)
    private Integer trainSamples;

    @Column(name = "test_samples", nullable = false)
    private Integer testSamples;

    @Column(name = "dataset_count", nullable = false)
    private Integer datasetCount = 0;

    @Column(name = "feature_importance_json", columnDefinition = "LONGTEXT")
    private String featureImportanceJson;

    @Column(name = "model_version", length = 40)
    private String modelVersion;

    @Column(name = "trained_at", nullable = false)
    private LocalDateTime trainedAt;

    @PrePersist
    protected void onCreate() {
        if (trainedAt == null) trainedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getModelName() { return modelName; }
    public void setModelName(String modelName) { this.modelName = modelName; }
    public String getTargetName() { return targetName; }
    public void setTargetName(String targetName) { this.targetName = targetName; }
    public Double getMae() { return mae; }
    public void setMae(Double mae) { this.mae = mae; }
    public Double getRmse() { return rmse; }
    public void setRmse(Double rmse) { this.rmse = rmse; }
    public Double getR2Score() { return r2Score; }
    public void setR2Score(Double r2Score) { this.r2Score = r2Score; }
    public Integer getTrainSamples() { return trainSamples; }
    public void setTrainSamples(Integer trainSamples) { this.trainSamples = trainSamples; }
    public Integer getTestSamples() { return testSamples; }
    public void setTestSamples(Integer testSamples) { this.testSamples = testSamples; }
    public Integer getDatasetCount() { return datasetCount; }
    public void setDatasetCount(Integer datasetCount) { this.datasetCount = datasetCount; }
    public String getFeatureImportanceJson() { return featureImportanceJson; }
    public void setFeatureImportanceJson(String featureImportanceJson) { this.featureImportanceJson = featureImportanceJson; }
    public String getModelVersion() { return modelVersion; }
    public void setModelVersion(String modelVersion) { this.modelVersion = modelVersion; }
    public LocalDateTime getTrainedAt() { return trainedAt; }
    public void setTrainedAt(LocalDateTime trainedAt) { this.trainedAt = trainedAt; }
}
