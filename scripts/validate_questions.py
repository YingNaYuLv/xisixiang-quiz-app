import json
from pathlib import Path

FORBIDDEN_TOKENS = ["核对", "人工", "⚠"]


def main() -> None:
    project_root = Path(__file__).resolve().parents[1]
    data_path = project_root / "src" / "data" / "questions.json"

    raw = data_path.read_text(encoding="utf-8")
    for token in FORBIDDEN_TOKENS:
        if token in raw:
            raise AssertionError(f"Forbidden token {token!r} found in {data_path}")

    questions = json.loads(raw)
    if not isinstance(questions, list) or not questions:
        raise AssertionError("questions.json must be a non-empty list")

    errors: list[str] = []
    chapters: set[str] = set()
    single_count = 0
    multiple_count = 0

    for idx, q in enumerate(questions, start=1):
        if q.get("id") != idx:
            errors.append(f"Question index {idx}: expected id={idx}, got {q.get('id')}")
        chapter = q.get("chapter", "")
        if not chapter or not isinstance(chapter, str):
            errors.append(f"Q{idx}: missing chapter")
        else:
            chapters.add(chapter)

        stem = q.get("stem", "")
        if not isinstance(stem, str) or not stem.strip():
            errors.append(f"Q{idx}: empty stem")

        options = q.get("options", [])
        if not isinstance(options, list) or len(options) < 2:
            errors.append(f"Q{idx}: fewer than 2 options")
            option_keys: list[str] = []
        else:
            option_keys = [opt.get("key", "") for opt in options]
            if len(set(option_keys)) != len(option_keys):
                errors.append(f"Q{idx}: duplicate option keys {option_keys}")
            for opt in options:
                if not opt.get("key") or not isinstance(opt.get("text"), str) or not opt["text"].strip():
                    errors.append(f"Q{idx}: invalid option {opt}")

        answer = q.get("answer", [])
        if not isinstance(answer, list) or not answer:
            errors.append(f"Q{idx}: missing answer")
        else:
            if answer != sorted(set(answer)):
                errors.append(f"Q{idx}: answer not sorted/unique: {answer}")
            for a in answer:
                if a not in option_keys:
                    errors.append(f"Q{idx}: answer key {a!r} not in options {option_keys}")

        qtype = q.get("type")
        if qtype == "single":
            single_count += 1
            if len(answer) != 1:
                errors.append(f"Q{idx}: single type has {len(answer)} answers")
        elif qtype == "multiple":
            multiple_count += 1
            if len(answer) < 2:
                errors.append(f"Q{idx}: multiple type has {len(answer)} answers")
        else:
            errors.append(f"Q{idx}: invalid type {qtype!r}")

        if "explanation" not in q or not isinstance(q["explanation"], str):
            errors.append(f"Q{idx}: explanation must be a string")

    if errors:
        for err in errors:
            print("ERROR:", err)
        raise SystemExit(1)

    print(
        f"Total: {len(questions)} | Single: {single_count} | Multiple: {multiple_count} "
        f"| Chapters: {len(chapters)} | Missing answers: 0 | Missing options: 0 "
        f"| Forbidden markers: 0"
    )
    print("VALIDATION PASSED")


if __name__ == "__main__":
    main()
