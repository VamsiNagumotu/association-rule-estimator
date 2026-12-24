"""
FastAPI Microservice for:
  - Dataset validation & statistical characterization (/api/dataset/analyze)
  - ML model training & retraining (/api/model/train)
  - Pre-execution computational cost prediction (/api/model/predict)
  - Actual mlxtend Apriori execution (/api/apriori/execute)
  - Estimated vs Actual comparison (/api/evaluation/compare)
  - Model evaluation metrics & feature importance (/api/model/performance)
"""

from __future__ import annotations

import logging
import os
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from apriori_engine import execute_apriori
from dataset_processor import DatasetValidationError, parse_transactions
from evaluation import compare_prediction_vs_actual
from feature_extractor import build_model_feature_vector, extract_features
from model_trainer import TRAINING_CSV, train_all_models
from performance_monitor import get_hardware_info
from prediction_engine import ModelNotTrainedError, load_metadata, predict_costs

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("apriori-ml-service")

app = FastAPI(
    title="Apriori Cost Estimator — ML Service",
    description="Dataset characterization, ML cost estimation, and genuine mlxtend Apriori execution.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------- Request Schemas ----------------

class AnalyzeDatasetRequest(BaseModel):
    file_path: str = Field(..., description="Absolute path to uploaded CSV file")


class PredictRequest(BaseModel):
    total_transactions: float = Field(..., gt=0)
    unique_items: float = Field(..., gt=0)
    avg_transaction_length: float = Field(..., gt=0)
    max_transaction_length: float = Field(..., gt=0)
    density: float = Field(..., gt=0, le=1.0)
    min_support: float = Field(..., ge=0.001, le=1.0)
    min_confidence: float = Field(..., ge=0.01, le=1.0)
    selected_model: str = Field(default="Random Forest Regressor")


class AprioriExecuteRequest(BaseModel):
    file_path: str = Field(..., description="Absolute path to uploaded CSV file")
    min_support: float = Field(..., ge=0.001, le=1.0)
    min_confidence: float = Field(..., ge=0.01, le=1.0)
    max_rules: int = Field(default=500, ge=10, le=2000)
    max_len: int | None = Field(default=5, ge=2, le=8)


class TrainRequest(BaseModel):
    extra_records: list[dict[str, Any]] | None = None
    test_size: float = Field(default=0.2, ge=0.1, le=0.4)


class CompareRequest(BaseModel):
    predicted: dict[str, Any]
    actual: dict[str, Any]


# ---------------- Endpoints ----------------

@app.get("/health")
def health_check():
    model_ready = False
    model_version = None
    training_samples = 0
    try:
        meta = load_metadata()
        model_ready = True
        model_version = meta.get("model_version")
        training_samples = int(meta.get("total_samples", 0))
    except Exception:
        pass
    return {
        "status": "UP",
        "service": "python-ml-service",
        "model_ready": model_ready,
        "model_version": model_version,
        "training_samples": training_samples,
        "hardware": get_hardware_info(),
    }


@app.post("/api/dataset/analyze")
def analyze_dataset(req: AnalyzeDatasetRequest):
    try:
        if not os.path.exists(req.file_path):
            raise HTTPException(status_code=404, detail=f"Dataset file not found: {req.file_path}")
        parsed = parse_transactions(req.file_path)
        features = extract_features(
            parsed["transactions"],
            missing_values=parsed["missing_values"],
        )
        return {
            "status": "VALID",
            "detected_format": parsed["detected_format"],
            "raw_row_count": parsed["raw_row_count"],
            "columns": parsed["columns"],
            "column_mapping": parsed["column_mapping"],
            "preview_rows": parsed["preview_rows"],
            "validation_notes": parsed["validation_notes"],
            "features": features,
        }
    except DatasetValidationError as exc:
        logger.warning("Dataset validation failed: %s", exc)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Unexpected error analyzing dataset")
        raise HTTPException(status_code=500, detail=f"Dataset analysis error: {exc}") from exc


@app.post("/api/model/train")
def train_models(req: TrainRequest | None = None):
    try:
        extra = req.extra_records if req else None
        test_size = req.test_size if req else 0.2
        metadata = train_all_models(
            training_csv_path=TRAINING_CSV,
            extra_records=extra,
            test_size=test_size,
        )
        return {
            "status": "TRAINED",
            "metadata": metadata,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error training models")
        raise HTTPException(status_code=500, detail=f"Model training error: {exc}") from exc


@app.post("/api/model/predict")
def predict(req: PredictRequest):
    try:
        feat_dict = {
            "total_transactions": req.total_transactions,
            "unique_items": req.unique_items,
            "avg_transaction_length": req.avg_transaction_length,
            "max_transaction_length": req.max_transaction_length,
            "density": req.density,
            "min_support": req.min_support,
            "min_confidence": req.min_confidence,
        }
        return predict_costs(feat_dict, selected_model=req.selected_model)
    except ModelNotTrainedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error during prediction")
        raise HTTPException(status_code=500, detail=f"Prediction error: {exc}") from exc


@app.post("/api/apriori/execute")
def run_apriori(req: AprioriExecuteRequest):
    try:
        if not os.path.exists(req.file_path):
            raise HTTPException(status_code=404, detail=f"Dataset file not found: {req.file_path}")
        parsed = parse_transactions(req.file_path)
        result = execute_apriori(
            transactions=parsed["transactions"],
            min_support=req.min_support,
            min_confidence=req.min_confidence,
            max_rules=req.max_rules,
            max_len=req.max_len,
            include_rules=True,
        )
        features = extract_features(parsed["transactions"], missing_values=parsed["missing_values"])
        result["feature_vector"] = build_model_feature_vector(
            features, min_support=req.min_support, min_confidence=req.min_confidence
        )
        return result
    except DatasetValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except MemoryError as exc:
        raise HTTPException(
            status_code=413,
            detail="Apriori exceeded safe memory limits for this low minimum support. Increase min_support and retry.",
        ) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Unexpected error executing Apriori")
        raise HTTPException(status_code=500, detail=f"Apriori execution error: {exc}") from exc


@app.post("/api/evaluation/compare")
def evaluate_comparison(req: CompareRequest):
    try:
        return compare_prediction_vs_actual(req.predicted, req.actual)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Comparison error: {exc}") from exc


@app.get("/api/model/performance")
def model_performance():
    try:
        return load_metadata()
    except ModelNotTrainedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load model metadata: {exc}") from exc


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("ML_SERVICE_PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
