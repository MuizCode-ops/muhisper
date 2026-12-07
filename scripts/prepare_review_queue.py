"""Pre-downloads real Malaysian speech clips from Hugging Face into training_data/queue."""

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.dataset_collector import DEFAULT_HF_DATASET, fetch_review_batch


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare Malaysian STT audio clips for Listen & Review.")
    parser.add_argument("--count", type=int, default=40, help="Number of audio clips to fetch (default: 40)")
    parser.add_argument("--offset", type=int, default=None, help="Dataset row offset (default: continue from last)")
    parser.add_argument("--dataset", type=str, default=DEFAULT_HF_DATASET, help="Hugging Face dataset ID")
    args = parser.parse_args()

    print(f"Fetching {args.count} Malaysian speech clips from {args.dataset}...")
    result = fetch_review_batch(count=args.count, offset=args.offset, dataset=args.dataset)
    counts = result["queue"]["counts"]
    print(
        f"Done! Added {result['added']} clips. "
        f"Queue total: {counts['total']} (pending: {counts['pending']}, approved: {counts['approved']})."
    )


if __name__ == "__main__":
    main()
