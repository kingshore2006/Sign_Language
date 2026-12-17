from datetime import datetime

from pydantic import BaseModel


class TopPrediction(BaseModel):
    letter: str
    confidence: float


class PredictionResponse(BaseModel):
    predicted_letter: str
    confidence: float
    low_confidence: bool
    top_predictions: list[TopPrediction]
    supported_classes: list[str]


class PredictionRecord(BaseModel):
    id: int
    predicted_letter: str
    confidence: float
    image_filename: str | None
    created_at: datetime

    model_config = {"from_attributes": True}
