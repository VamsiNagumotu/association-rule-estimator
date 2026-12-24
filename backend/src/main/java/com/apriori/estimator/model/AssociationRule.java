package com.apriori.estimator.model;

import jakarta.persistence.*;

@Entity
@Table(name = "association_rules")
public class AssociationRule {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "experiment_id", nullable = false)
    private Experiment experiment;

    @Column(nullable = false, length = 500)
    private String antecedents;

    @Column(nullable = false, length = 500)
    private String consequents;

    @Column(nullable = false)
    private Double support;

    @Column(nullable = false)
    private Double confidence;

    @Column(nullable = false)
    private Double lift;

    private Double leverage;

    private Double conviction;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Experiment getExperiment() { return experiment; }
    public void setExperiment(Experiment experiment) { this.experiment = experiment; }
    public String getAntecedents() { return antecedents; }
    public void setAntecedents(String antecedents) { this.antecedents = antecedents; }
    public String getConsequents() { return consequents; }
    public void setConsequents(String consequents) { this.consequents = consequents; }
    public Double getSupport() { return support; }
    public void setSupport(Double support) { this.support = support; }
    public Double getConfidence() { return confidence; }
    public void setConfidence(Double confidence) { this.confidence = confidence; }
    public Double getLift() { return lift; }
    public void setLift(Double lift) { this.lift = lift; }
    public Double getLeverage() { return leverage; }
    public void setLeverage(Double leverage) { this.leverage = leverage; }
    public Double getConviction() { return conviction; }
    public void setConviction(Double conviction) { this.conviction = conviction; }
}
