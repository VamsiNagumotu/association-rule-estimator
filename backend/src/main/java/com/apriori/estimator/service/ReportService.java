package com.apriori.estimator.service;

import com.apriori.estimator.model.*;
import com.apriori.estimator.repository.*;
import com.lowagie.text.*;
import com.lowagie.text.Font;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Service
public class ReportService {

    private final ExperimentService experimentService;
    private final DatasetFeaturesRepository featuresRepository;
    private final ModelPredictionRepository predictionRepository;
    private final AprioriResultRepository aprioriResultRepository;
    private final AssociationRuleRepository ruleRepository;

    public ReportService(
            ExperimentService experimentService,
            DatasetFeaturesRepository featuresRepository,
            ModelPredictionRepository predictionRepository,
            AprioriResultRepository aprioriResultRepository,
            AssociationRuleRepository ruleRepository) {
        this.experimentService = experimentService;
        this.featuresRepository = featuresRepository;
        this.predictionRepository = predictionRepository;
        this.aprioriResultRepository = aprioriResultRepository;
        this.ruleRepository = ruleRepository;
    }

    @Transactional(readOnly = true)
    public byte[] generatePdfReport(Long userId, Long experimentId) {
        Experiment exp = experimentService.getOwnedExperiment(userId, experimentId);
        Dataset ds = exp.getDataset();
        DatasetFeatures f = featuresRepository.findByDatasetId(ds.getId()).orElse(null);
        ModelPrediction pred = predictionRepository.findByExperimentId(exp.getId()).orElse(null);
        AprioriResult ar = aprioriResultRepository.findByExperimentId(exp.getId()).orElse(null);
        List<AssociationRule> rules = ruleRepository.findByExperimentIdOrderByLiftDesc(exp.getId());

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 40, 40, 40, 40);
        PdfWriter.getInstance(doc, baos);
        doc.open();

        Font titleFont = new Font(Font.HELVETICA, 18, Font.BOLD, new Color(15, 23, 42));
        Font subtitleFont = new Font(Font.HELVETICA, 10, Font.NORMAL, new Color(71, 85, 105));
        Font sectionFont = new Font(Font.HELVETICA, 12, Font.BOLD, new Color(29, 78, 216));
        Font bodyFont = new Font(Font.HELVETICA, 9.5f, Font.NORMAL, new Color(30, 41, 59));
        Font boldFont = new Font(Font.HELVETICA, 9.5f, Font.BOLD, new Color(15, 23, 42));
        Font thFont = new Font(Font.HELVETICA, 9, Font.BOLD, Color.WHITE);

        Paragraph title = new Paragraph("Scalable Association-Rule Mining Estimator with Apriori Baseline", titleFont);
        title.setSpacingAfter(4);
        doc.add(title);

        Paragraph sub = new Paragraph(
                "Experiment Validation Report  |  Experiment #" + exp.getId() + ": " + exp.getName()
                        + "\nStatus: " + exp.getStatus() + "  |  Created: " + exp.getCreatedAt(),
                subtitleFont);
        sub.setSpacingAfter(14);
        doc.add(sub);

        // 1. Dataset Characteristics
        doc.add(sectionTitle("1. Dataset Characteristics", sectionFont));
        PdfPTable dsTable = new PdfPTable(2);
        dsTable.setWidthPercentage(100);
        dsTable.setSpacingAfter(12);
        addKeyVal(dsTable, "Dataset Name", ds.getName() + " (" + ds.getOriginalFilename() + ")", boldFont, bodyFont);
        addKeyVal(dsTable, "Detected Format", ds.getFormatType(), boldFont, bodyFont);
        if (f != null) {
            addKeyVal(dsTable, "Total Transactions", String.valueOf(f.getTotalTransactions()), boldFont, bodyFont);
            addKeyVal(dsTable, "Unique Items", String.valueOf(f.getUniqueItems()), boldFont, bodyFont);
            addKeyVal(dsTable, "Total Item Occurrences", String.valueOf(f.getTotalItemOccurrences()), boldFont, bodyFont);
            addKeyVal(dsTable, "Avg / Min / Max Length",
                    String.format("%.2f / %d / %d", f.getAvgTransactionLength(), f.getMinTransactionLength(), f.getMaxTransactionLength()),
                    boldFont, bodyFont);
            addKeyVal(dsTable, "Transaction Density",
                    String.format("%.6f  (Occurrences / (N x M))", f.getDensity()), boldFont, bodyFont);
            addKeyVal(dsTable, "Missing Values / Duplicates",
                    f.getMissingValues() + " / " + f.getDuplicateTransactions(), boldFont, bodyFont);
        }
        doc.add(dsTable);

        // 2. Experiment Configuration
        doc.add(sectionTitle("2. Experiment Configuration", sectionFont));
        PdfPTable cfgTable = new PdfPTable(2);
        cfgTable.setWidthPercentage(100);
        cfgTable.setSpacingAfter(12);
        addKeyVal(cfgTable, "Minimum Support", String.format("%.4f (%.2f%%)", exp.getMinSupport(), exp.getMinSupport() * 100), boldFont, bodyFont);
        addKeyVal(cfgTable, "Minimum Confidence", String.format("%.4f (%.2f%%)", exp.getMinConfidence(), exp.getMinConfidence() * 100), boldFont, bodyFont);
        addKeyVal(cfgTable, "Selected ML Model", exp.getSelectedModel(), boldFont, bodyFont);
        if (pred != null) {
            addKeyVal(cfgTable, "Model Version / Training Samples", pred.getModelVersion() + " (" + pred.getTrainingSamplesUsed() + " real runs)", boldFont, bodyFont);
        }
        doc.add(cfgTable);

        // 3. Estimated vs Actual Comparison
        doc.add(sectionTitle("3. Estimated (ML Prediction) vs Actual (Apriori Baseline)", sectionFont));
        PdfPTable cmpTable = new PdfPTable(4);
        cmpTable.setWidthPercentage(100);
        cmpTable.setWidths(new float[]{2.4f, 1.7f, 1.7f, 1.5f});
        cmpTable.setSpacingAfter(12);
        addHeaderRow(cmpTable, new String[]{"Metric", "ML Predicted", "Actual Measured", "Error (%)"}, thFont);
        addCompareRow(cmpTable, "Execution Time (ms)",
                pred != null ? String.format("%.3f", pred.getPredictedRuntimeMs()) : "N/A",
                ar != null ? String.format("%.3f", ar.getActualRuntimeMs()) : "Not executed",
                ar != null && ar.getRuntimeErrorPct() != null ? String.format("%.2f%%", ar.getRuntimeErrorPct()) : "N/A",
                bodyFont);
        addCompareRow(cmpTable, "Peak Memory (MB)",
                pred != null ? String.format("%.5f", pred.getPredictedMemoryMb()) : "N/A",
                ar != null ? String.format("%.5f", ar.getActualMemoryPeakMb()) : "Not executed",
                ar != null && ar.getMemoryErrorPct() != null ? String.format("%.2f%%", ar.getMemoryErrorPct()) : "N/A",
                bodyFont);
        addCompareRow(cmpTable, "Candidate Itemsets",
                pred != null ? String.format("%.1f", pred.getPredictedCandidates()) : "N/A",
                ar != null ? String.valueOf(ar.getActualCandidates()) : "Not executed",
                ar != null && ar.getCandidateErrorPct() != null ? String.format("%.2f%%", ar.getCandidateErrorPct()) : "N/A",
                bodyFont);
        addCompareRow(cmpTable, "Frequent Itemsets",
                pred != null ? String.format("%.1f", pred.getPredictedFrequentItemsets()) : "N/A",
                ar != null ? String.valueOf(ar.getActualFrequentItemsets()) : "Not executed",
                ar != null && ar.getFrequentErrorPct() != null ? String.format("%.2f%%", ar.getFrequentErrorPct()) : "N/A",
                bodyFont);
        doc.add(cmpTable);

        if (ar != null && ar.getMeasurementNotes() != null) {
            Paragraph notes = new Paragraph("Measurement Methodology: " + ar.getMeasurementNotes(), subtitleFont);
            notes.setSpacingAfter(12);
            doc.add(notes);
        }

        // 4. Top Discovered Association Rules
        doc.add(sectionTitle("4. Top Association Rules (sorted by Lift, showing up to 25)", sectionFont));
        if (rules.isEmpty()) {
            doc.add(new Paragraph("No association rules generated for this experiment configuration.", bodyFont));
        } else {
            PdfPTable rTable = new PdfPTable(5);
            rTable.setWidthPercentage(100);
            rTable.setWidths(new float[]{2.7f, 2.3f, 1.0f, 1.0f, 1.0f});
            rTable.setSpacingAfter(12);
            addHeaderRow(rTable, new String[]{"Antecedents", "Consequents", "Support", "Confidence", "Lift"}, thFont);
            int limit = Math.min(25, rules.size());
            for (int i = 0; i < limit; i++) {
                AssociationRule r = rules.get(i);
                rTable.addCell(bodyCell(r.getAntecedents(), bodyFont));
                rTable.addCell(bodyCell(r.getConsequents(), bodyFont));
                rTable.addCell(bodyCell(String.format("%.4f", r.getSupport()), bodyFont));
                rTable.addCell(bodyCell(String.format("%.4f", r.getConfidence()), bodyFont));
                rTable.addCell(bodyCell(String.format("%.3f", r.getLift()), bodyFont));
            }
            doc.add(rTable);
        }

        // 5. Conclusion
        doc.add(sectionTitle("5. Research Summary & Conclusion", sectionFont));
        String conclusion;
        if (pred != null && ar != null) {
            conclusion = String.format(
                    "Before executing Apriori, the %s model estimated a runtime of %.3f ms and %.5f MB peak memory. "
                            + "Actual mlxtend Apriori execution completed in %.3f ms with %.5f MB peak memory, discovering "
                            + "%d frequent itemsets and %d association rules (from %d evaluated candidate itemsets). "
                            + "Percentage prediction error is calculated as |Actual - Predicted| / Actual x 100.",
                    pred.getModelName(), pred.getPredictedRuntimeMs(), pred.getPredictedMemoryMb(),
                    ar.getActualRuntimeMs(), ar.getActualMemoryPeakMb(),
                    ar.getActualFrequentItemsets(), ar.getTotalRules(), ar.getActualCandidates());
        } else {
            conclusion = "Complete both the ML cost estimation stage and actual Apriori execution stage to generate full validation metrics.";
        }
        doc.add(new Paragraph(conclusion, bodyFont));

        doc.close();
        return baos.toByteArray();
    }

    @Transactional(readOnly = true)
    public byte[] generateCsvReport(Long userId, Long experimentId) {
        Experiment exp = experimentService.getOwnedExperiment(userId, experimentId);
        Dataset ds = exp.getDataset();
        DatasetFeatures f = featuresRepository.findByDatasetId(ds.getId()).orElse(null);
        ModelPrediction pred = predictionRepository.findByExperimentId(exp.getId()).orElse(null);
        AprioriResult ar = aprioriResultRepository.findByExperimentId(exp.getId()).orElse(null);
        List<AssociationRule> rules = ruleRepository.findByExperimentIdOrderByLiftDesc(exp.getId());

        StringBuilder sb = new StringBuilder();
        sb.append("SECTION,KEY,VALUE\n");
        sb.append("PROJECT,Title,\"Scalable Association-Rule Mining Estimator with Apriori Baseline\"\n");
        sb.append("EXPERIMENT,ID,").append(exp.getId()).append("\n");
        sb.append("EXPERIMENT,Name,").append(csv(exp.getName())).append("\n");
        sb.append("EXPERIMENT,Status,").append(exp.getStatus()).append("\n");
        sb.append("EXPERIMENT,MinSupport,").append(exp.getMinSupport()).append("\n");
        sb.append("EXPERIMENT,MinConfidence,").append(exp.getMinConfidence()).append("\n");
        sb.append("EXPERIMENT,SelectedModel,").append(csv(exp.getSelectedModel())).append("\n");
        sb.append("DATASET,Name,").append(csv(ds.getName())).append("\n");
        sb.append("DATASET,Format,").append(ds.getFormatType()).append("\n");
        if (f != null) {
            sb.append("FEATURES,TotalTransactions,").append(f.getTotalTransactions()).append("\n");
            sb.append("FEATURES,UniqueItems,").append(f.getUniqueItems()).append("\n");
            sb.append("FEATURES,TotalItemOccurrences,").append(f.getTotalItemOccurrences()).append("\n");
            sb.append("FEATURES,AvgTransactionLength,").append(f.getAvgTransactionLength()).append("\n");
            sb.append("FEATURES,MinTransactionLength,").append(f.getMinTransactionLength()).append("\n");
            sb.append("FEATURES,MaxTransactionLength,").append(f.getMaxTransactionLength()).append("\n");
            sb.append("FEATURES,Density,").append(f.getDensity()).append("\n");
            sb.append("FEATURES,MissingValues,").append(f.getMissingValues()).append("\n");
            sb.append("FEATURES,DuplicateTransactions,").append(f.getDuplicateTransactions()).append("\n");
        }
        if (pred != null) {
            sb.append("PREDICTION,ModelName,").append(csv(pred.getModelName())).append("\n");
            sb.append("PREDICTION,RuntimeMs,").append(pred.getPredictedRuntimeMs()).append("\n");
            sb.append("PREDICTION,MemoryPeakMb,").append(pred.getPredictedMemoryMb()).append("\n");
            sb.append("PREDICTION,CandidateItemsets,").append(pred.getPredictedCandidates()).append("\n");
            sb.append("PREDICTION,FrequentItemsets,").append(pred.getPredictedFrequentItemsets()).append("\n");
        }
        if (ar != null) {
            sb.append("ACTUAL,RuntimeMs,").append(ar.getActualRuntimeMs()).append("\n");
            sb.append("ACTUAL,EncodingRuntimeMs,").append(ar.getEncodingRuntimeMs()).append("\n");
            sb.append("ACTUAL,MemoryPeakMb,").append(ar.getActualMemoryPeakMb()).append("\n");
            sb.append("ACTUAL,MemoryDeltaMb,").append(ar.getActualMemoryDeltaMb()).append("\n");
            sb.append("ACTUAL,CandidateItemsets,").append(ar.getActualCandidates()).append("\n");
            sb.append("ACTUAL,FrequentItemsets,").append(ar.getActualFrequentItemsets()).append("\n");
            sb.append("ACTUAL,TotalRules,").append(ar.getTotalRules()).append("\n");
            sb.append("ERROR_PCT,RuntimeErrorPct,").append(ar.getRuntimeErrorPct()).append("\n");
            sb.append("ERROR_PCT,MemoryErrorPct,").append(ar.getMemoryErrorPct()).append("\n");
            sb.append("ERROR_PCT,CandidateErrorPct,").append(ar.getCandidateErrorPct()).append("\n");
            sb.append("ERROR_PCT,FrequentErrorPct,").append(ar.getFrequentErrorPct()).append("\n");
        }
        sb.append("\nASSOCIATION_RULES\n");
        sb.append("Antecedents,Consequents,Support,Confidence,Lift,Leverage,Conviction\n");
        for (AssociationRule r : rules) {
            sb.append(csv(r.getAntecedents())).append(",")
              .append(csv(r.getConsequents())).append(",")
              .append(r.getSupport()).append(",")
              .append(r.getConfidence()).append(",")
              .append(r.getLift()).append(",")
              .append(r.getLeverage() != null ? r.getLeverage() : "").append(",")
              .append(r.getConviction() != null ? r.getConviction() : "").append("\n");
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private Paragraph sectionTitle(String text, Font font) {
        Paragraph p = new Paragraph(text, font);
        p.setSpacingBefore(6);
        p.setSpacingAfter(6);
        return p;
    }

    private void addKeyVal(PdfPTable t, String key, String val, Font kFont, Font vFont) {
        PdfPCell c1 = new PdfPCell(new Phrase(key, kFont));
        c1.setBackgroundColor(new Color(248, 250, 252));
        c1.setBorderColor(new Color(226, 232, 240));
        c1.setPadding(6);
        PdfPCell c2 = new PdfPCell(new Phrase(val != null ? val : "N/A", vFont));
        c2.setBorderColor(new Color(226, 232, 240));
        c2.setPadding(6);
        t.addCell(c1);
        t.addCell(c2);
    }

    private void addHeaderRow(PdfPTable t, String[] headers, Font font) {
        for (String h : headers) {
            PdfPCell c = new PdfPCell(new Phrase(h, font));
            c.setBackgroundColor(new Color(15, 23, 42));
            c.setPadding(6);
            c.setBorderColor(new Color(15, 23, 42));
            t.addCell(c);
        }
    }

    private void addCompareRow(PdfPTable t, String metric, String pred, String act, String err, Font font) {
        t.addCell(bodyCell(metric, font));
        t.addCell(bodyCell(pred, font));
        t.addCell(bodyCell(act, font));
        t.addCell(bodyCell(err, font));
    }

    private PdfPCell bodyCell(String text, Font font) {
        PdfPCell c = new PdfPCell(new Phrase(text != null ? text : "", font));
        c.setPadding(5);
        c.setBorderColor(new Color(226, 232, 240));
        return c;
    }

    private String csv(String s) {
        if (s == null) return "\"\"";
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }
}
