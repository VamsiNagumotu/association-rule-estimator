package com.apriori.estimator.service;

import com.apriori.estimator.exception.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

@Service
public class MlClientService {

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;
    private final String mlServiceUrl;

    public MlClientService(
            ObjectMapper objectMapper,
            @Value("${app.ml-service.url:http://localhost:8000}") String mlServiceUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10_000);
        factory.setReadTimeout(120_000);
        this.restTemplate = new RestTemplate(factory);
        this.objectMapper = objectMapper;
        this.mlServiceUrl = mlServiceUrl.replaceAll("/+$", "");
    }

    public JsonNode getHealth() {
        try {
            ResponseEntity<JsonNode> resp = restTemplate.getForEntity(mlServiceUrl + "/health", JsonNode.class);
            return resp.getBody();
        } catch (Exception ex) {
            return objectMapper.createObjectNode()
                    .put("status", "DOWN")
                    .put("error", ex.getMessage());
        }
    }

    public JsonNode analyzeDataset(String absoluteFilePath) {
        return postJson("/api/dataset/analyze", Map.of("file_path", absoluteFilePath));
    }

    public JsonNode predictCost(Map<String, Object> payload) {
        return postJson("/api/model/predict", payload);
    }

    public JsonNode executeApriori(Map<String, Object> payload) {
        return postJson("/api/apriori/execute", payload);
    }

    public JsonNode compareEvaluation(Map<String, Object> predicted, Map<String, Object> actual) {
        return postJson("/api/evaluation/compare", Map.of("predicted", predicted, "actual", actual));
    }

    public JsonNode trainModels(Map<String, Object> payload) {
        return postJson("/api/model/train", payload == null ? Map.of() : payload);
    }

    public JsonNode getModelPerformance() {
        try {
            ResponseEntity<JsonNode> resp = restTemplate.getForEntity(
                    mlServiceUrl + "/api/model/performance", JsonNode.class);
            return resp.getBody();
        } catch (HttpStatusCodeException ex) {
            throw translateHttpError(ex);
        } catch (ResourceAccessException ex) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Python ML service is unreachable at " + mlServiceUrl + ". Ensure it is running on port 8000.");
        }
    }

    private JsonNode postJson(String path, Map<String, Object> payload) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);
        try {
            ResponseEntity<JsonNode> resp = restTemplate.exchange(
                    mlServiceUrl + path, HttpMethod.POST, entity, JsonNode.class);
            return resp.getBody();
        } catch (HttpStatusCodeException ex) {
            throw translateHttpError(ex);
        } catch (ResourceAccessException ex) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Python ML service is unreachable at " + mlServiceUrl + ". Please start the ML service.");
        }
    }

    private ApiException translateHttpError(HttpStatusCodeException ex) {
        String detail = ex.getResponseBodyAsString();
        try {
            JsonNode node = objectMapper.readTree(detail);
            if (node.has("detail")) {
                detail = node.get("detail").asText();
            }
        } catch (Exception ignored) {
        }
        HttpStatus status = HttpStatus.resolve(ex.getStatusCode().value());
        return new ApiException(status != null ? status : HttpStatus.BAD_GATEWAY, detail);
    }
}
