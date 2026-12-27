"""
Dataset validation, format detection, and preprocessing module.
Supports:
  1. Format 1 (TransactionID + delimited Items column)
  2. Format 2a (Wide item columns: Item1, Item2, ..., one transaction per row)
  3. Format 2b (One-hot / binary matrix format: 0/1 or True/False)
  4. Format 2c (Long transactional format: TransactionID + single Item per row)
"""

from __future__ import annotations

import csv
import io
import re
from pathlib import Path
from typing import Any

import pandas as pd

TX_ID_HINTS = (
    "transaction", "trans_id", "tid", "tx_id", "txid", "order", "invoice",
    "basket", "receipt", "bill", "cart", "id"
)
ITEMS_HINTS = (
    "items", "item_list", "products", "product_list", "basket", "goods",
    "purchased", "description", "articles", "entries", "sku"
)
SINGLE_ITEM_HINTS = ("item", "product", "itemname", "item_name", "sku", "goods", "description")

BINARY_TRUE = {"1", "true", "t", "yes", "y"}
BINARY_FALSE = {"0", "false", "f", "no", "n", ""}


class DatasetValidationError(ValueError):
    """Raised when an uploaded CSV cannot be parsed into valid transactions."""


def _clean_item(val: Any) -> str:
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return ""
    s = str(val).strip()
    if s.lower() in {"nan", "null", "none", "n/a", "na"}:
        return ""
    # Normalize internal whitespace
    return re.sub(r"\s+", " ", s)


def _detect_delimiter(sample_text: str) -> str:
    try:
        dialect = csv.Sniffer().sniff(sample_text[:4096], delimiters=",;\t|")
        return dialect.delimiter
    except Exception:
        return ","


def _detect_item_list_separator(series: pd.Series) -> str | None:
    non_null = [str(v) for v in series.dropna().head(50) if str(v).strip()]
    if not non_null:
        return None
    for sep in [",", ";", "|", "/"]:
        multi_count = sum(1 for v in non_null if sep in v)
        if multi_count >= max(1, int(len(non_null) * 0.2)):
            return sep
    return None


def _is_binary_matrix(df: pd.DataFrame) -> bool:
    if df.shape[1] < 2:
        return False
    checked = 0
    binary_cols = 0
    for col in df.columns:
        vals = {_clean_item(v).lower() for v in df[col].head(100)}
        vals.discard("")
        if not vals:
            continue
        checked += 1
        if vals.issubset(BINARY_TRUE | BINARY_FALSE):
            binary_cols += 1
    return checked >= 2 and binary_cols / checked >= 0.8


def _is_tx_id_column(col_name: str, series: pd.Series) -> bool:
    low = str(col_name).strip().lower()
    if any(hint in low for hint in TX_ID_HINTS) and "item" not in low and "product" not in low:
        return True
    # Heuristic: sequential IDs like T001, INV001, 1001
    sample = [_clean_item(v) for v in series.dropna().head(20)]
    if sample and all(re.match(r"^[A-Za-z]{0,5}[-_]?\d+$", s) for s in sample):
        return True
    return False


def _load_dataframe(file_path: str | Path) -> pd.DataFrame:
    path = Path(file_path)
    if not path.exists():
        raise DatasetValidationError(f"Dataset file not found: {path}")
    raw_bytes = path.read_bytes()
    if not raw_bytes or len(raw_bytes.strip()) == 0:
        raise DatasetValidationError(
            "The uploaded CSV file is empty. Please upload a file containing transactional rows."
        )
    # Try common encodings safely
    text = None
    for enc in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            text = raw_bytes.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise DatasetValidationError(
            "Unable to decode file as text. Ensure it is a valid UTF-8 or Latin-1 CSV file."
        )

    delimiter = _detect_delimiter(text)
    try:
        df = pd.read_csv(
            io.StringIO(text),
            sep=delimiter,
            dtype=str,
            keep_default_na=False,
            on_bad_lines="skip",
        )
    except Exception as exc:
        raise DatasetValidationError(
            f"Failed to parse CSV structure: {exc}. Verify headers and comma-separated formatting."
        ) from exc

    if df.empty or df.shape[1] == 0:
        raise DatasetValidationError(
            "CSV contains headers only or no readable columns. Add transactional rows and try again."
        )

    # Check for single column where each row might be a comma-free invalid line
    df.columns = [str(c).strip() if str(c).strip() else f"Col_{i+1}" for i, c in enumerate(df.columns)]
    return df


def parse_transactions(file_path: str | Path) -> dict[str, Any]:
    """
    Loads a CSV dataset, auto-detects its transactional format, validates content,
    and returns normalized transactions along with format metadata and preview rows.
    """
    df = _load_dataframe(file_path)
    raw_row_count = int(len(df))
    cols = list(df.columns)

    # Count missing / blank cells globally in raw table
    missing_values = int(sum(1 for col in cols for v in df[col] if _clean_item(v) == ""))

    preview_rows = df.head(10).to_dict(orient="records")
    transactions: list[list[str]] = []
    detected_format = "UNKNOWN"
    column_mapping: dict[str, Any] = {"columns": cols}
    validation_notes: list[str] = []

    # Case 1: Format 1 (TransactionID + delimited Items column) — check 2+ columns
    item_list_col = None
    tx_col = None
    if len(cols) >= 2:
        for col in cols:
            low = col.lower()
            sep = _detect_item_list_separator(df[col])
            if sep is not None and (
                any(h in low for h in ITEMS_HINTS) or len(cols) == 2
            ):
                item_list_col = col
                column_mapping["item_separator"] = sep
                break
        if item_list_col is not None:
            other_cols = [c for c in cols if c != item_list_col]
            for oc in other_cols:
                if _is_tx_id_column(oc, df[oc]):
                    tx_col = oc
                    break
            if tx_col is None and other_cols:
                tx_col = other_cols[0]

            sep = column_mapping["item_separator"]
            detected_format = "FORMAT_1_DELIMITED_ITEMS"
            column_mapping["transaction_id_column"] = tx_col
            column_mapping["items_column"] = item_list_col

            empty_tx = 0
            for _, row in df.iterrows():
                raw_items = _clean_item(row[item_list_col])
                if not raw_items:
                    empty_tx += 1
                    continue
                items = sorted({it for it in (_clean_item(p) for p in raw_items.split(sep)) if it})
                if items:
                    transactions.append(items)
            if empty_tx:
                validation_notes.append(f"Skipped {empty_tx} row(s) with empty item list.")

    # Case 2: Binary / one-hot matrix format
    if not transactions and _is_binary_matrix(df):
        id_cols = [c for c in cols if _is_tx_id_column(c, df[c])]
        item_cols = [c for c in cols if c not in id_cols]
        if item_cols:
            detected_format = "FORMAT_2B_BINARY_MATRIX"
            column_mapping["transaction_id_column"] = id_cols[0] if id_cols else None
            column_mapping["item_columns"] = item_cols
            for _, row in df.iterrows():
                items = sorted({c for c in item_cols if _clean_item(row[c]).lower() in BINARY_TRUE})
                if items:
                    transactions.append(items)

    # Case 3: Long transactional format (exactly 2 columns or clear tx_id + single item, repeated tx_ids)
    if not transactions and len(cols) == 2:
        c0, c1 = cols[0], cols[1]
        c0_is_tx = _is_tx_id_column(c0, df[c0])
        c1_is_tx = _is_tx_id_column(c1, df[c1])
        c0_unique_ratio = df[c0].nunique() / max(len(df), 1)
        c1_unique_ratio = df[c1].nunique() / max(len(df), 1)

        chosen_tx, chosen_item = None, None
        if c0_is_tx and not c1_is_tx and c0_unique_ratio < 0.98:
            chosen_tx, chosen_item = c0, c1
        elif c1_is_tx and not c0_is_tx and c1_unique_ratio < 0.98:
            chosen_tx, chosen_item = c1, c0
        elif any(h in c1.lower() for h in SINGLE_ITEM_HINTS) and c0_unique_ratio < 0.95:
            chosen_tx, chosen_item = c0, c1

        if chosen_tx and chosen_item:
            detected_format = "FORMAT_2C_LONG_TRANSACTIONAL"
            column_mapping["transaction_id_column"] = chosen_tx
            column_mapping["items_column"] = chosen_item
            grouped: dict[str, set[str]] = {}
            for _, row in df.iterrows():
                tid = _clean_item(row[chosen_tx])
                item = _clean_item(row[chosen_item])
                if tid and item:
                    grouped.setdefault(tid, set()).add(item)
            transactions = [sorted(v) for v in grouped.values() if v]
            validation_notes.append(
                f"Grouped {raw_row_count} long-format rows into {len(transactions)} transactions using '{chosen_tx}'."
            )

    # Case 4: Format 2a (Wide item columns: Item1, Item2, ..., one transaction per row)
    if not transactions and len(cols) >= 2:
        # Ignore a leading ID or item-count column (e.g., "TransactionID", "Item(s)", "Count") if present
        item_cols = list(cols)
        first_low = cols[0].strip().lower()
        looks_like_count = (
            first_low in {"item(s)", "items_count", "item_count", "count", "num_items", "total_items", "n_items", "qty"}
            or all(re.match(r"^\d+$", _clean_item(v)) for v in df[cols[0]].head(30) if _clean_item(v))
        )
        if looks_like_count and not all(re.match(r"^\d+$", _clean_item(v)) for v in df[cols[1]].head(30) if _clean_item(v)):
            item_cols = cols[1:]
            column_mapping["ignored_count_column"] = cols[0]
            validation_notes.append(f"Ignored numeric count column '{cols[0]}'.")
        elif _is_tx_id_column(cols[0], df[cols[0]]) and df[cols[0]].nunique() >= max(1, int(len(df) * 0.9)):
            item_cols = cols[1:]
            column_mapping["transaction_id_column"] = cols[0]
        if item_cols:
            detected_format = "FORMAT_2A_WIDE_ITEM_COLUMNS"
            column_mapping["item_columns"] = item_cols
            for _, row in df.iterrows():
                items = sorted({it for it in (_clean_item(row[c]) for c in item_cols) if it})
                if items:
                    transactions.append(items)

    # Case 5: Single column with comma/semicolon-separated items
    if not transactions and len(cols) == 1:
        col = cols[0]
        sep = _detect_item_list_separator(df[col])
        if sep is not None:
            detected_format = "FORMAT_1_SINGLE_COLUMN_ITEMS"
            column_mapping["items_column"] = col
            column_mapping["item_separator"] = sep
            for _, row in df.iterrows():
                raw_items = _clean_item(row[col])
                if not raw_items:
                    continue
                items = sorted({it for it in (_clean_item(p) for p in raw_items.split(sep)) if it})
                if items:
                    transactions.append(items)

    if len(transactions) < 2:
        raise DatasetValidationError(
            "Could not extract at least 2 valid transactions. Supported formats: "
            "(1) 'TransactionID,Items' where Items are comma/semicolon separated (e.g., T001,\"Milk,Bread\"); "
            "(2) Wide columns ('Item1,Item2,Item3,...'); "
            "(3) Long format ('TransactionID,Item' with repeated IDs); or "
            "(4) Binary 0/1 matrix."
        )

    # Compute unique item count quick sanity check
    unique_items = {it for tx in transactions for it in tx}
    if len(unique_items) < 2:
        raise DatasetValidationError(
            "Dataset contains fewer than 2 unique items. Association rule mining requires at least 2 distinct items."
        )

    if not validation_notes:
        validation_notes.append(
            f"Successfully validated {len(transactions)} transactions and {len(unique_items)} unique items "
            f"using format {detected_format}."
        )

    return {
        "transactions": transactions,
        "raw_row_count": raw_row_count,
        "detected_format": detected_format,
        "column_mapping": column_mapping,
        "preview_rows": preview_rows,
        "columns": cols,
        "missing_values": missing_values,
        "validation_notes": " ".join(validation_notes),
    }
