package com.apriori.estimator.service;

import com.apriori.estimator.exception.ApiException;
import com.apriori.estimator.model.Dataset;
import com.apriori.estimator.model.DatasetFeatures;
import com.apriori.estimator.model.User;
import com.apriori.estimator.repository.DatasetFeaturesRepository;
import com.apriori.estimator.repository.DatasetRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.*;

@Service
public class DatasetService {

    private static final long MAX_FILE_SIZE_BYTES = 25L * 1024L * 1024L;

    private final DatasetRepository datasetRepository;
    private final DatasetFeaturesRepository featuresRepository;
    private final AuthService authService;
    private final MlClientService mlClientService;
    private final ObjectMapper objectMapper;
    private final Path uploadDir;

    public DatasetService(
            DatasetRepository datasetRepository,
            DatasetFeaturesRepository featuresRepository,
            AuthService authService,
            MlClientService mlClientService,
            ObjectMapper objectMapper,
            @Value("${app.upload-dir:./uploads}") String uploadDir) {
        this.datasetRepository = datasetRepository;
        this.featuresRepository = featuresRepository;
        this.authService = authService;
        this.mlClientService = mlClientService;
        this.objectMapper = objectMapper;
        this.uploadDir = Paths.get(uploadDir).toAbsolutePath().normalize();
    }

    @Transactional
    public Map<String, Object> uploadAndAnalyze(Long userId, MultipartFile file, String customName) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please select a non-empty CSV file to upload.");
        }
        String origName = Optional.ofNullable(file.getOriginalFilename()).orElse("dataset.csv");
        if (!origName.toLowerCase().endsWith(".csv") && !origName.toLowerCase().endsWith(".txt")) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Unsupported file type. Please upload a .csv transactional dataset file.");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "File size exceeds 25 MB limit.");
        }

        User user = authService.getRequiredUser(userId);
        Path savedPath = storeFile(userId, origName, file);

        // Call Python ML service to validate, detect format, preview, and extract features
        JsonNode analysis;
        try {
            analysis = mlClientService.analyzeDataset(savedPath.toAbsolutePath().toString());
        } catch (ApiException ex) {
            // Remove invalid uploaded file from disk so no junk stays behind
            try { Files.deleteIfExists(savedPath); } catch (IOException ignored) {}
            throw ex;
        }

        String dsName = (customName != null && !customName.isBlank())
                ? customName.trim()
                : origName.replaceFirst("(?i)\\.(csv|txt)$", "");

        Dataset dataset = new Dataset();
        dataset.setUser(user);
        dataset.setName(dsName);
        dataset.setOriginalFilename(origName);
        dataset.setStoredPath(savedPath.toAbsolutePath().toString());
        dataset.setFormatType(analysis.path("detected_format").asText("AUTO"));
        dataset.setFileSizeBytes(file.getSize());
        dataset.setRowCount(analysis.path("raw_row_count").asInt(0));
        dataset.setStatus("ANALYZED");
        dataset.setValidationNotes(analysis.path("validation_notes").asText(""));
        dataset.setColumnMappingJson(writeJson(analysis.path("column_mapping")));
        dataset.setPreviewJson(writeJson(analysis.path("preview_rows")));
        dataset = datasetRepository.save(dataset);

        JsonNode featNode = analysis.path("features");
        DatasetFeatures features = new DatasetFeatures();
        features.setDataset(dataset);
        features.setTotalTransactions(featNode.path("total_transactions").asInt(0));
        features.setUniqueItems(featNode.path("unique_items").asInt(0));
        features.setTotalItemOccurrences(featNode.path("total_item_occurrences").asInt(0));
        features.setAvgTransactionLength(featNode.path("avg_transaction_length").asDouble(0.0));
        features.setMinTransactionLength(featNode.path("min_transaction_length").asInt(0));
        features.setMaxTransactionLength(featNode.path("max_transaction_length").asInt(0));
        features.setStdTransactionLength(featNode.path("std_transaction_length").asDouble(0.0));
        features.setDensity(featNode.path("density").asDouble(0.0));
        features.setMissingValues(featNode.path("missing_values").asInt(0));
        features.setDuplicateTransactions(featNode.path("duplicate_transactions").asInt(0));
        features.setItemFrequencyJson(writeJson(featNode.path("item_frequency")));
        features.setLengthDistributionJson(writeJson(featNode.path("length_distribution")));
        featuresRepository.save(features);

        dataset.setFeatures(features);
        return toDetailDto(dataset, features);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listDatasets(Long userId) {
        List<Dataset> list = datasetRepository.findByUserIdOrderByUploadedAtDesc(userId);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Dataset d : list) {
            DatasetFeatures f = featuresRepository.findByDatasetId(d.getId()).orElse(null);
            out.add(toSummaryDto(d, f));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getDataset(Long userId, Long datasetId) {
        Dataset d = getOwnedDataset(userId, datasetId);
        DatasetFeatures f = featuresRepository.findByDatasetId(d.getId()).orElse(null);
        return toDetailDto(d, f);
    }

    @Transactional
    public void deleteDataset(Long userId, Long datasetId) {
        Dataset d = getOwnedDataset(userId, datasetId);
        String storedPath = d.getStoredPath();
        datasetRepository.delete(d);
        if (storedPath != null) {
            try { Files.deleteIfExists(Paths.get(storedPath)); } catch (IOException ignored) {}
        }
    }

    public Dataset getOwnedDataset(Long userId, Long datasetId) {
        return datasetRepository.findByIdAndUserId(datasetId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Dataset not found."));
    }

    public Map<String, Object> toSummaryDto(Dataset d, DatasetFeatures f) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", d.getId());
        m.put("name", d.getName());
        m.put("originalFilename", d.getOriginalFilename());
        m.put("formatType", d.getFormatType());
        m.put("fileSizeBytes", d.getFileSizeBytes());
        m.put("rowCount", d.getRowCount());
        m.put("status", d.getStatus());
        m.put("validationNotes", d.getValidationNotes());
        m.put("uploadedAt", d.getUploadedAt());
        if (f != null) {
            m.put("totalTransactions", f.getTotalTransactions());
            m.put("uniqueItems", f.getUniqueItems());
            m.put("avgTransactionLength", f.getAvgTransactionLength());
            m.put("density", f.getDensity());
            m.put("missingValues", f.getMissingValues());
            m.put("duplicateTransactions", f.getDuplicateTransactions());
        }
        return m;
    }

    public Map<String, Object> toDetailDto(Dataset d, DatasetFeatures f) {
        Map<String, Object> m = toSummaryDto(d, f);
        m.put("columnMapping", readJson(d.getColumnMappingJson()));
        m.put("previewRows", readJson(d.getPreviewJson()));
        if (f != null) {
            Map<String, Object> fDto = new LinkedHashMap<>();
            fDto.put("totalTransactions", f.getTotalTransactions());
            fDto.put("uniqueItems", f.getUniqueItems());
            fDto.put("totalItemOccurrences", f.getTotalItemOccurrences());
            fDto.put("avgTransactionLength", f.getAvgTransactionLength());
            fDto.put("minTransactionLength", f.getMinTransactionLength());
            fDto.put("maxTransactionLength", f.getMaxTransactionLength());
            fDto.put("stdTransactionLength", f.getStdTransactionLength());
            fDto.put("density", f.getDensity());
            fDto.put("missingValues", f.getMissingValues());
            fDto.put("duplicateTransactions", f.getDuplicateTransactions());
            fDto.put("itemFrequency", readJson(f.getItemFrequencyJson()));
            fDto.put("lengthDistribution", readJson(f.getLengthDistributionJson()));
            fDto.put("analyzedAt", f.getAnalyzedAt());
            m.put("features", fDto);
        }
        return m;
    }

    private Path storeFile(Long userId, String origName, MultipartFile file) {
        try {
            Path userDir = uploadDir.resolve("user_" + userId);
            Files.createDirectories(userDir);
            String safeName = origName.replaceAll("[^A-Za-z0-9._-]", "_");
            String uniqueName = System.currentTimeMillis() + "_" + UUID.randomUUID().toString().substring(0, 8) + "_" + safeName;
            Path target = userDir.resolve(uniqueName).normalize();
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return target;
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to save uploaded CSV file: " + ex.getMessage());
        }
    }

    private String writeJson(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) return null;
        try {
            return objectMapper.writeValueAsString(node);
        } catch (Exception e) {
            return null;
        }
    }

    private Object readJson(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, Object.class);
        } catch (Exception e) {
            return null;
        }
    }
}
