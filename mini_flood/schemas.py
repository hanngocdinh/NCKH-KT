from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class TelemetryPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: int = Field(default=1, ge=1, le=2)
    device_id: str = Field(min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    # Mỗi lần thiết bị khởi động có một boot_id mới. Giá trị mặc định chỉ để
    # các client V2 cũ tiếp tục hoạt động; firmware mới luôn gửi trường này.
    boot_id: str = Field(
        default="legacy", min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$"
    )
    sequence_no: int = Field(ge=0)
    timestamp: datetime | None = None
    sample_interval_ms: int | None = Field(default=None, ge=1, le=3_600_000)
    sample_age_ms: int = Field(default=0, ge=0, le=604_800_000)
    rain_interval_mm: float = Field(ge=0, le=500)
    rain_rate_mmh: float = Field(ge=0, le=2000)
    water_level_cm: float = Field(ge=0, le=500)
    quality_flags: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("timestamp")
    @classmethod
    def timestamp_requires_timezone(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("timestamp phải có múi giờ")
        return value

    @model_validator(mode="after")
    def validate_v2_timing(self) -> "TelemetryPayload":
        if self.schema_version == 2 and self.sample_interval_ms is None:
            raise ValueError("schema_version=2 yêu cầu sample_interval_ms")
        return self

    @field_validator("quality_flags")
    @classmethod
    def normalize_flags(cls, value: list[str]) -> list[str]:
        flags = []
        for item in value:
            normalized = item.strip().lower().replace(" ", "_")
            if normalized and normalized not in flags:
                flags.append(normalized[:64])
        return flags


class TelemetryResponse(BaseModel):
    accepted: bool
    duplicate: bool = False
    quality_status: str
    server_timestamp: datetime


class ExperimentStart(BaseModel):
    model_config = ConfigDict(extra="forbid")

    device_id: str = Field(min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    experiment_id: str = Field(min_length=3, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")
    scenario: str = Field(pattern=r"^(normal|warning|danger|recovery)$")


class StationConfigUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    overflow_level_cm: float = Field(gt=0, le=1000)
    warning_margin_cm: float = Field(gt=0, le=1000)
    hysteresis_cm: float = Field(ge=0, le=100)
    recovery_hold_seconds: int = Field(ge=0, le=86400)
    display_name: str | None = Field(default=None, max_length=120)
    location_desc: str | None = Field(default=None, max_length=240)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    source_type: str | None = Field(default=None, pattern=r"^(real|simulated)$")

    @model_validator(mode="after")
    def validate_relationships(self) -> "StationConfigUpdate":
        warning_level = self.overflow_level_cm - self.warning_margin_cm
        if warning_level <= 0:
            raise ValueError("warning_margin_cm phải nhỏ hơn overflow_level_cm")
        if self.hysteresis_cm >= min(warning_level, self.warning_margin_cm):
            raise ValueError(
                "hysteresis_cm phải nhỏ hơn cả ngưỡng cảnh báo và vùng đệm cảnh báo"
            )
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Cần nhập đủ cả vĩ độ (latitude) và kinh độ (longitude)")
        return self


class StationLocationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: str | None = Field(default=None, max_length=120)
    location_desc: str | None = Field(default=None, max_length=240)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    source_type: str = Field(default="real", pattern=r"^(real|simulated)$")

    @model_validator(mode="after")
    def validate_coordinate_pair(self) -> "StationLocationUpdate":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Cần nhập đủ cả vĩ độ (latitude) và kinh độ (longitude)")
        return self


class StationRenameRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    new_device_id: str = Field(min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


class NotificationSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    telegram_enabled: bool = True
    telegram_bot_token: str | None = Field(default=None, max_length=256)
    clear_telegram_token: bool = False
    telegram_chat_id: str | None = Field(default=None, max_length=128)
    email_enabled: bool | None = None
    smtp_host: str | None = Field(default=None, max_length=256)
    smtp_port: int | None = Field(default=None, ge=1, le=65535)
    smtp_username: str | None = Field(default=None, max_length=256)
    smtp_password: str | None = Field(default=None, max_length=256)
    clear_smtp_password: bool = False
    email_from: str | None = Field(default=None, max_length=256)
    email_to: str | None = Field(default=None, max_length=512)


class TelegramPingRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bot_token: str | None = Field(default=None, max_length=256)
    chat_id: str | None = Field(default=None, max_length=128)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class CreateUserRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(..., min_length=3, max_length=64, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(..., min_length=4, max_length=128)
    display_name: str = Field(default="", max_length=80)
    role: Literal["user", "admin"] = "user"


class UpdateUserRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: str | None = Field(default=None, max_length=80)
    role: Literal["user", "admin"] | None = None
    password: str | None = Field(default=None, min_length=4, max_length=128)
