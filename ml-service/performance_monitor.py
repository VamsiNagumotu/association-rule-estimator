"""
Genuine runtime, peak memory, RSS delta, and hardware monitoring utilities.
Uses time.perf_counter(), tracemalloc, and psutil for reproducible measurements.
"""

from __future__ import annotations

import gc
import os
import platform
import time
import tracemalloc
from contextlib import contextmanager
from dataclasses import dataclass, field
from typing import Any

import psutil


@dataclass
class MeasurementResult:
    runtime_ms: float = 0.0
    memory_peak_mb: float = 0.0
    memory_delta_mb: float = 0.0
    hardware: dict[str, Any] = field(default_factory=dict)


def get_hardware_info() -> dict[str, Any]:
    mem = psutil.virtual_memory()
    return {
        "os": platform.platform(),
        "processor": platform.processor() or platform.machine(),
        "cpu_cores_logical": psutil.cpu_count(logical=True),
        "cpu_cores_physical": psutil.cpu_count(logical=False),
        "total_ram_gb": round(mem.total / (1024 ** 3), 2),
        "python_version": platform.python_version(),
    }


@contextmanager
def measure_execution():
    """
    Context manager that measures:
      - wall-clock runtime (ms) via time.perf_counter()
      - peak Python heap allocation (MB) via tracemalloc
      - process RSS delta (MB) via psutil
    """
    gc.collect()
    proc = psutil.Process(os.getpid())
    rss_before = proc.memory_info().rss

    tracemalloc.start()
    t0 = time.perf_counter()
    result = MeasurementResult(hardware=get_hardware_info())
    try:
        yield result
    finally:
        t1 = time.perf_counter()
        _, peak_bytes = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        rss_after = proc.memory_info().rss

        result.runtime_ms = round((t1 - t0) * 1000.0, 4)
        result.memory_peak_mb = round(peak_bytes / (1024.0 * 1024.0), 6)
        result.memory_delta_mb = round(max(0.0, (rss_after - rss_before) / (1024.0 * 1024.0)), 6)
