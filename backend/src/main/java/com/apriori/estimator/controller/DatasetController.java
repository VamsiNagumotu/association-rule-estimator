package com.apriori.estimator.controller;

import com.apriori.estimator.service.DatasetService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/datasets")
public class DatasetController {

    private final DatasetService datasetService;

    public DatasetController(DatasetService datasetService) {
        this.datasetService = datasetService;
    }

    @PostMapping("/upload")
    public ResponseEntity<Map<String, Object>> upload(
            Authentication auth,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "name", required = false) String name) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(datasetService.uploadAndAnalyze(userId, file, name));
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> list(Authentication auth) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(datasetService.listDatasets(userId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> get(Authentication auth, @PathVariable Long id) {
        Long userId = (Long) auth.getPrincipal();
        return ResponseEntity.ok(datasetService.getDataset(userId, id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        Long userId = (Long) auth.getPrincipal();
        datasetService.deleteDataset(userId, id);
        return ResponseEntity.noContent().build();
    }
}
