package com.apriori.estimator.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "apriori_results")
public class AprioriResult {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "experiment_id", nullable = false, unique = true)
    private Experiment experiment;

    @Column(name = "actual_runtime_ms", nullable = false)
    private Double actualRuntimeMs;

    @Column(name = "encoding_runtime_ms", nullable = false)
    private Double encodingRuntimeMs = 0.0;

    @Column(name = "actual_memory_peak_mb", nullable = false)
    private Double actualMemoryPeakMb;

    @Column(name = "actual_memory_delta_mb", nullable = false)
    private Double actualMemoryDeltaMb = 0.0;

    @Column(name = "actual_candidates", nullable = false)
    private Integer actualCandidates = 0;

    @Column(name = "actual_frequent_itemsets", nullable = false)
    private Integer actualFrequentItemsets = 0;

    @Column(name = "total_rules", nullable = false)
    private Integer totalRules = 0;

    @Column(name = "max_itemset_length", nullable = false)
    private Integer maxItemsetLength = 0;

    @Column(name = "runtime_error_pct")
    private Double runtimeErrorPct;

    @Column(name = "memory_error_pct")
    private Double memoryErrorPct;

    @Column(name = "candidate_error_pct")
    private Double candidateErrorPct;

    @Column(name = "frequent_error_pct")
    private Double frequentErrorPct;

    @Column(name = "hardware_info_json", columnDefinition = "TEXT")
    private String hardwareInfoJson;

    @Column(name = "measurement_notes", columnDefinition = "TEXT")
    private String measurementNotes;

    @Column(name = "executed_at", nullable = false)
    private LocalDateTime executedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        executedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Experiment getExperiment() { return experiment; }
    public void setExperiment(Experiment experiment) { this.experiment = experiment; }
    public Double getActualRuntimeMs() { return actualRuntimeMs; }
    public void setActualRuntimeMs(Double actualRuntimeMs) { this.actualRuntimeMs = actualRuntimeMs; }
    public Double getEncodingRuntimeMs() { return encodingRuntimeMs; }
    public void setEncodingRuntimeMs(Double encodingRuntimeMs) { this.encodingRuntimeMs = encodingRuntimeMs; }
    public Double getActualMemoryPeakMb() { return actualMemoryPeakMb; }
    public void setActualMemoryPeakMb(Double actualMemoryPeakMb) { this.actualMemoryPeakMb = actualMemoryPeakMb; }
    public Double getActualMemoryDeltaMb() { return actualMemoryDeltaMb; }
    public void setActualMemoryDeltaMb(Double actualMemoryDeltaMb) { this.actualMemoryDeltaMb = actualMemoryDeltaMb; }
    public Integer getActualCandidates() { return actualCandidates; }
    public void setActualCandidates(Integer actualCandidates) { this.actualCandidates = actualCandidates; }
    public Integer getActualFrequentItemsets() { return actualFrequentItemsets; }
    public void setActualFrequentItemsets(Integer actualFrequentItemsets) { this.actualFrequentItemsets = actualFrequentItemsets; }
    public Integer getTotalRules() { return totalRules; }
    public void setTotalRules(Integer totalRules) { this.totalRules = totalRules; }
    public Integer getMaxItemsetLength() { return maxItemsetLength; }
    public void setMaxItemsetLength(Integer maxItemsetLength) { this.maxItemsetLength = maxItemsetLength; }
    public Double getRuntimeErrorPct() { return runtimeErrorPct; }
    public void setRuntimeErrorPct(Double runtimeErrorPct) { this.runtimeErrorPct = runtimeErrorPct; }
    public Double getMemoryErrorPct() { return memoryErrorPct; }
    public void setMemoryErrorPct(Double memoryErrorPct) { this.memoryErrorPct = memoryErrorPct; }
    public Double getCandidateErrorPct() { return candidateErrorPct; }
    public void setCandidateErrorPct(Double candidateErrorPct) { this.candidateErrorPct = candidateErrorPct; }
    public Double getFrequentErrorPct() { return frequentErrorPct; }
    public void setFrequentErrorPct(Double frequentErrorPct) { this.frequentErrorPct = frequentErrorPct; }
    public String getHardwareInfoJson() { return hardwareInfoJson; }
    public void setHardwareInfoJson(String hardwareInfoJson) { this.hardwareInfoJson = hardwareInfoJson; }
    public String getMeasurementNotes() { return measurementNotes; }
    public void setMeasurementNotes(String measurementNotes) { this.measurementNotes = measurementNotes; }
    public LocalDateTime getExecutedAt() { return executedAt; }
}
