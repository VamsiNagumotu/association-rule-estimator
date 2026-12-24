"""
Generates realistic sample transactional CSV datasets in multiple formats
for user testing, demos, and reproducible Apriori baseline experiments.

All datasets are clearly documented as synthetically generated retail-basket
benchmark datasets with realistic co-purchase correlations. No Apriori results
or ML metrics are fabricated; the ML service runs genuine Apriori executions
on these and additional varied-density datasets to collect real training data.
"""

import csv
import os
import random
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SAMPLE_DIR = BASE_DIR / "sample-datasets"
BENCHMARK_DIR = BASE_DIR / "ml-service" / "data" / "benchmark_datasets"

SAMPLE_DIR.mkdir(parents=True, exist_ok=True)
BENCHMARK_DIR.mkdir(parents=True, exist_ok=True)


def generate_transactions(
    rng: random.Random,
    n_tx: int,
    catalog: list[str],
    bundles: list[tuple[list[str], float]],
    noise_lambda: float = 1.6,
    min_len: int = 1,
    max_len: int = 10,
) -> list[list[str]]:
    transactions = []
    for _ in range(n_tx):
        items = set()
        for bundle_items, prob in bundles:
            if rng.random() < prob:
                for it in bundle_items:
                    if rng.random() < 0.85:
                        items.add(it)
        extra = max(0, int(round(rng.expovariate(1.0 / max(noise_lambda, 0.3)))))
        for _ in range(extra):
            items.add(rng.choice(catalog))
        while len(items) < min_len:
            items.add(rng.choice(catalog))
        items_list = sorted(items)
        if len(items_list) > max_len:
            rng.shuffle(items_list)
            items_list = sorted(items_list[:max_len])
        transactions.append(items_list)
    return transactions


def write_format1(path: Path, tx_col: str, item_col: str, prefix: str, txs: list[list[str]]):
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([tx_col, item_col])
        for i, items in enumerate(txs, start=1):
            writer.writerow([f"{prefix}{i:04d}", ",".join(items)])


def write_format2(path: Path, txs: list[list[str]]):
    max_cols = max(len(t) for t in txs)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([f"Item{c}" for c in range(1, max_cols + 1)])
        for items in txs:
            padded = items + [""] * (max_cols - len(items))
            writer.writerow(padded)


def write_long_format(path: Path, tx_col: str, item_col: str, prefix: str, txs: list[list[str]]):
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([tx_col, item_col])
        for i, items in enumerate(txs, start=1):
            tid = f"{prefix}{i:04d}"
            for it in items:
                writer.writerow([tid, it])


def main():
    rng = random.Random(42)

    # 1. Supermarket Format 1 (500 tx, 28 items)
    grocery_items = [
        "Milk", "Bread", "Butter", "Eggs", "Cheese", "Yogurt", "Cereal",
        "Coffee", "Tea", "Sugar", "Pasta", "Tomato Sauce", "Parmesan",
        "Olive Oil", "Garlic", "Onion", "Rice", "Chicken", "Apples",
        "Bananas", "Orange Juice", "Chips", "Soda", "Cookies", "Chocolate",
        "Flour", "Baking Powder", "Salt"
    ]
    grocery_bundles = [
        (["Milk", "Bread", "Butter"], 0.42),
        (["Milk", "Cereal", "Bananas"], 0.28),
        (["Pasta", "Tomato Sauce", "Parmesan", "Garlic"], 0.26),
        (["Coffee", "Sugar", "Milk"], 0.30),
        (["Chips", "Soda", "Cookies"], 0.24),
        (["Eggs", "Bread", "Cheese"], 0.27),
        (["Rice", "Chicken", "Onion", "Olive Oil"], 0.22),
    ]
    tx_super = generate_transactions(rng, 500, grocery_items, grocery_bundles, noise_lambda=1.4, max_len=10)
    # Introduce a couple of duplicate rows naturally and realistic variety
    write_format1(SAMPLE_DIR / "supermarket_format1.csv", "TransactionID", "Items", "T", tx_super)

    # 2. Electronics Format 2 (350 tx, 20 items, wide Item1..ItemN columns)
    elec_items = [
        "Laptop", "Laptop Bag", "Wireless Mouse", "Mechanical Keyboard", "USB-C Hub",
        "Monitor", "HDMI Cable", "Webcam", "Headphones", "Phone", "Phone Case",
        "Screen Protector", "Fast Charger", "Power Bank", "SSD 1TB", "Flash Drive",
        "Mouse Pad", "Bluetooth Speaker", "Smartwatch", "Surge Protector"
    ]
    elec_bundles = [
        (["Laptop", "Laptop Bag", "Wireless Mouse", "USB-C Hub"], 0.34),
        (["Monitor", "HDMI Cable", "Mechanical Keyboard", "Mouse Pad"], 0.26),
        (["Phone", "Phone Case", "Screen Protector", "Fast Charger"], 0.40),
        (["Webcam", "Headphones", "USB-C Hub"], 0.22),
        (["Power Bank", "Fast Charger", "Flash Drive"], 0.20),
    ]
    tx_elec = generate_transactions(rng, 350, elec_items, elec_bundles, noise_lambda=1.0, max_len=7)
    write_format2(SAMPLE_DIR / "electronics_format2.csv", tx_elec)

    # 3. Pharmacy Format 1 with custom column names (800 tx, 32 items)
    pharm_items = [
        "Vitamin C", "Vitamin D", "Multivitamin", "Zinc", "Pain Reliever",
        "Cough Syrup", "Throat Lozenges", "Nasal Spray", "Tissue Box", "Hand Sanitizer",
        "Face Mask", "Thermometer", "Bandages", "Antiseptic Cream", "Gauze Pad",
        "Sunscreen", "Aloe Gel", "Lip Balm", "Moisturizer", "Shampoo",
        "Conditioner", "Body Wash", "Toothpaste", "Toothbrush", "Mouthwash",
        "Allergy Relief", "Eye Drops", "Electrolyte Drink", "Herbal Tea", "Heating Pad",
        "Cold Pack", "Protein Bar"
    ]
    pharm_bundles = [
        (["Cough Syrup", "Throat Lozenges", "Tissue Box", "Herbal Tea"], 0.30),
        (["Vitamin C", "Vitamin D", "Zinc", "Multivitamin"], 0.28),
        (["Bandages", "Antiseptic Cream", "Gauze Pad"], 0.20),
        (["Toothpaste", "Toothbrush", "Mouthwash"], 0.32),
        (["Sunscreen", "Aloe Gel", "Lip Balm"], 0.22),
        (["Shampoo", "Conditioner", "Body Wash"], 0.26),
    ]
    tx_pharm = generate_transactions(rng, 800, pharm_items, pharm_bundles, noise_lambda=1.3, max_len=9)
    write_format1(SAMPLE_DIR / "pharmacy_format1.csv", "OrderID", "Products", "ORD", tx_pharm)

    # 4. Coffee Shop Demo (250 tx, 16 items) - crisp small dataset for instant classroom demo
    cafe_items = [
        "Espresso", "Latte", "Cappuccino", "Americano", "Cold Brew", "Matcha Tea",
        "Croissant", "Muffin", "Bagel", "Cream Cheese", "Sandwich", "Brownie",
        "Oat Milk", "Cookie", "Orange Juice", "Mineral Water"
    ]
    cafe_bundles = [
        (["Latte", "Croissant"], 0.44),
        (["Bagel", "Cream Cheese", "Americano"], 0.32),
        (["Cappuccino", "Muffin", "Cookie"], 0.28),
        (["Cold Brew", "Sandwich", "Brownie"], 0.24),
        (["Latte", "Oat Milk", "Bagel"], 0.22),
    ]
    tx_cafe = generate_transactions(rng, 250, cafe_items, cafe_bundles, noise_lambda=1.1, max_len=6)
    write_format1(SAMPLE_DIR / "coffee_shop_demo.csv", "TransactionID", "Items", "C", tx_cafe)

    # 5. Bookstore Large (1500 tx, 40 items)
    book_items = [f"Category_{i:02d}" for i in range(1, 16)] + [
        "Python Guide", "Algorithms Book", "ML Handbook", "SQL Basics", "Data Viz",
        "Notebook", "Ballpoint Pen", "Highlighter", "Sticky Notes", "Bookmark",
        "Sci-Fi Novel", "Mystery Novel", "Biography", "History Book", "Cookbook",
        "Travel Guide", "Sketchbook", "Pencils", "Eraser", "Tote Bag",
        "Reading Light", "Magazine", "Calendar", "Planner", "Desk Organizer"
    ]
    book_bundles = [
        (["Python Guide", "ML Handbook", "Algorithms Book", "Notebook"], 0.26),
        (["SQL Basics", "Data Viz", "Python Guide"], 0.22),
        (["Notebook", "Ballpoint Pen", "Highlighter", "Sticky Notes"], 0.34),
        (["Sci-Fi Novel", "Bookmark", "Reading Light"], 0.20),
        (["Sketchbook", "Pencils", "Eraser"], 0.18),
        (["Planner", "Calendar", "Sticky Notes"], 0.22),
    ]
    tx_books = generate_transactions(rng, 1500, book_items, book_bundles, noise_lambda=1.6, max_len=9)
    write_format1(SAMPLE_DIR / "bookstore_large.csv", "InvoiceID", "Basket", "INV", tx_books)

    # 6. Retail Dense Small (180 tx, 14 items) - long transactional format sample
    dense_items = [
        "Apples", "Bananas", "Milk", "Bread", "Butter", "Eggs", "Cheese",
        "Juice", "Coffee", "Yogurt", "Cereal", "Chips", "Soda", "Cookies"
    ]
    dense_bundles = [
        (["Milk", "Bread", "Butter", "Eggs"], 0.55),
        (["Apples", "Bananas", "Yogurt", "Cereal"], 0.45),
        (["Chips", "Soda", "Cookies", "Juice"], 0.42),
        (["Coffee", "Milk", "Cheese"], 0.38),
    ]
    tx_dense = generate_transactions(rng, 180, dense_items, dense_bundles, noise_lambda=2.0, max_len=9)
    write_long_format(SAMPLE_DIR / "retail_dense_long_format.csv", "BasketID", "ItemName", "B", tx_dense)

    # ------------------------------------------------------------
    # Generate 18 diverse benchmark datasets for ML training
    # Spanning N in [100..2500], M in [12..55], density in [0.06..0.38]
    # ------------------------------------------------------------
    specs = [
        ("bench_01_tiny_sparse", 100, 20, 0.20, 0.9, 6),
        ("bench_02_tiny_dense", 120, 12, 0.48, 1.8, 8),
        ("bench_03_small_sparse", 200, 28, 0.22, 1.1, 7),
        ("bench_04_small_mid", 250, 18, 0.34, 1.5, 8),
        ("bench_05_small_dense", 300, 14, 0.50, 2.0, 9),
        ("bench_06_med_sparse_1", 400, 35, 0.20, 1.2, 7),
        ("bench_07_med_mid_1", 500, 22, 0.32, 1.5, 8),
        ("bench_08_med_dense", 450, 16, 0.46, 1.9, 9),
        ("bench_09_med_wide", 600, 42, 0.22, 1.3, 8),
        ("bench_10_med_2", 750, 25, 0.30, 1.6, 8),
        ("bench_11_large_sparse", 1000, 45, 0.20, 1.2, 7),
        ("bench_12_large_mid", 1000, 28, 0.30, 1.6, 9),
        ("bench_13_large_dense", 850, 18, 0.44, 1.9, 9),
        ("bench_14_xlarge_sparse", 1400, 50, 0.18, 1.3, 8),
        ("bench_15_xlarge_mid", 1600, 30, 0.28, 1.7, 9),
        ("bench_16_xlarge_wide", 1800, 55, 0.20, 1.5, 8),
        ("bench_17_xxl_sparse", 2200, 40, 0.22, 1.4, 8),
        ("bench_18_xxl_mid", 2500, 32, 0.26, 1.6, 9),
    ]
    for idx, (name, n_tx, n_items, b_prob, noise, max_l) in enumerate(specs):
        brng = random.Random(1000 + idx)
        catalog = [f"Item_{k:02d}" for k in range(1, n_items + 1)]
        bundles = []
        n_bundles = max(3, min(8, n_items // 4))
        for _ in range(n_bundles):
            bsize = brng.randint(2, min(4, n_items))
            b_items = brng.sample(catalog, bsize)
            bundles.append((b_items, b_prob * brng.uniform(0.65, 1.15)))
        txs = generate_transactions(brng, n_tx, catalog, bundles, noise_lambda=noise, max_len=max_l)
        write_format1(BENCHMARK_DIR / f"{name}.csv", "TransactionID", "Items", "T", txs)

    print(f"Generated 6 sample datasets in {SAMPLE_DIR}")
    print(f"Generated {len(specs)} benchmark datasets in {BENCHMARK_DIR}")


if __name__ == "__main__":
    main()
