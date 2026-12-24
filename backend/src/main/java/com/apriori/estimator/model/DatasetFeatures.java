package com.apriori.estimator.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "dataset_features")
public class DatasetFeatures {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "dataset_id", nullable = false, unique = true)
    private Dataset dataset;

    @Column(name = "total_transactions", nullable = false)
    private Integer totalTransactions;

    @Column(name = "unique_items", nullable = false)
    private Integer uniqueItems;

    @Column(name = "total_item_occurrences", nullable = false)
    private Integer totalItemOccurrences;

    @Column(name = "avg_transaction_length", nullable = false)
    private Double avgTransactionLength;

    @Column(name = "min_transaction_length", nullable = false)
    private Integer minTransactionLength;

    @Column(name = "max_transaction_length", nullable = false)
    private Integer maxTransactionLength;

    @Column(name = "std_transaction_length", nullable = false)
    private Double stdTransactionLength = 0.0;

    @Column(nullable = false)
    private Double density;

    @Column(name = "missing_values", nullable = false)
    private Integer missingValues = 0;

    @Column(name = "duplicate_transactions", nullable = false)
    private Integer duplicateTransactions = 0;

    @Column(name = "item_frequency_json", columnDefinition = "LONGTEXT")
    private String itemFrequencyJson;

    @Column(name = "length_distribution_json", columnDefinition = "LONGTEXT")
    private String lengthDistributionJson;

    @Column(name = "analyzed_at", nullable = false)
    private LocalDateTime analyzedAt;

    @PrePersist
    @PreUpdate
    protected void onSave() {
        analyzedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Dataset getDataset() { return dataset; }
    public void setDataset(Dataset dataset) { this.dataset = dataset; }
    public Integer getTotalTransactions() { return totalTransactions; }
    public void setTotalTransactions(Integer totalTransactions) { this.totalTransactions = totalTransactions; }
    public Integer getUniqueItems() { return uniqueItems; }
    public void setUniqueItems(Integer uniqueItems) { this.uniqueItems = uniqueItems; }
    public Integer getTotalItemOccurrences() { return totalItemOccurrences; }
    public void setTotalItemOccurrences(Integer totalItemOccurrences) { this.totalItemOccurrences = totalItemOccurrences; }
    public Double getAvgTransactionLength() { return avgTransactionLength; }
    public void setAvgTransactionLength(Double avgTransactionLength) { this.avgTransactionLength = avgTransactionLength; }
    public Integer getMinTransactionLength() { return minTransactionLength; }
    public void setMinTransactionLength(Integer minTransactionLength) { this.minTransactionLength = minTransactionLength; }
    public Integer getMaxTransactionLength() { return maxTransactionLength; }
    public void setMaxTransactionLength(Integer maxTransactionLength) { this.maxTransactionLength = maxTransactionLength; }
    public Double getStdTransactionLength() { return stdTransactionLength; }
    public void setStdTransactionLength(Double stdTransactionLength) { this.stdTransactionLength = stdTransactionLength; }
    public Double getDensity() { return density; }
    public void setDensity(Double density) { this.density = density; }
    public Integer getMissingValues() { return missingValues; }
    public void setMissingValues(Integer missingValues) { this.missingValues = missingValues; }
    public Integer getDuplicateTransactions() { return duplicateTransactions; }
    public void setDuplicateTransactions(Integer duplicateTransactions) { this.duplicateTransactions = duplicateTransactions; }
    public String getItemFrequencyJson() { return itemFrequencyJson; }
    public void setItemFrequencyJson(String itemFrequencyJson) { this.itemFrequencyJson = itemFrequencyJson; }
    public String getLengthDistributionJson() { return lengthDistributionJson; }
    public void setLengthDistributionJson(String lengthDistributionJson) { this.lengthDistributionJson = lengthDistributionJson; }
    public LocalDateTime getAnalyzedAt() { return analyzedAt; }
}
