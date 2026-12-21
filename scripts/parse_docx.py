import json
import re
from pathlib import Path
import docx


MANUAL_NOTE_PATTERNS = [
    re.compile(r"【[^】]*(?:人工|核对|⚠)[^】]*】"),
    re.compile(r"\([^)]*(?:人工|核对|⚠)[^)]*\)"),
    re.compile(r"（[^）]*(?:人工|核对|⚠)[^）]*）"),
    re.compile(r"(?:需要?|⚠\uFE0F?)\s*人工\s*核对.*"),
]

CHAPTER_RE = re.compile(r"^(?:导论|第.+章)$")
STEM_RE = re.compile(r"^(\d+)\.\s*(.+)$")
OPTION_LINE_RE = re.compile(r"^[A-H][\.\、\．]")
OPTION_ITEM_RE = re.compile(r"^([A-H])[\.\、\．]\s*(.+)$")
ANSWER_RE = re.compile(r"^【答案】\s*([A-Ha-h]+)(.*)$")


def strip_manual_notes(text: str) -> str:
    cleaned = text
    for pat in MANUAL_NOTE_PATTERNS:
        cleaned = pat.sub("", cleaned)
    return cleaned.strip()


def parse_docx(docx_path: Path) -> list[dict]:
    doc = docx.Document(str(docx_path))
    questions: list[dict] = []
    cur_chapter = ""
    cur_section_type = ""
    cur_q: dict | None = None

    for i, para in enumerate(doc.paragraphs):
        raw = para.text.strip()
        if not raw or raw == "习思想作业题库":
            continue

        if CHAPTER_RE.match(raw):
            if cur_q is not None:
                raise ValueError(f"Unfinished question before chapter header at para {i}: {raw}")
            cur_chapter = raw
            continue

        if raw == "一、单选题":
            if cur_q is not None:
                raise ValueError(f"Unfinished question before section header at para {i}: {raw}")
            cur_section_type = "single"
            continue

        if raw == "二、多选题":
            if cur_q is not None:
                raise ValueError(f"Unfinished question before section header at para {i}: {raw}")
            cur_section_type = "multiple"
            continue

        m_ans = ANSWER_RE.match(raw)
        if m_ans:
            if cur_q is None:
                raise ValueError(f"Answer without question at para {i}: {raw}")
            ans_letters = sorted(set(m_ans.group(1).upper()))
            derived_type = "single" if len(ans_letters) == 1 else "multiple"
            if cur_section_type and derived_type != cur_section_type:
                raise ValueError(
                    f"Type mismatch at para {i} ({cur_chapter} #{cur_q['num']}): "
                    f"section={cur_section_type}, answer={ans_letters}"
                )
            extra = strip_manual_notes(m_ans.group(2))
            cur_q["answer"] = ans_letters
            cur_q["type"] = derived_type
            cur_q["explanation"] = extra
            questions.append(
                {
                    "id": len(questions) + 1,
                    "chapter": cur_q["chapter"],
                    "type": cur_q["type"],
                    "stem": strip_manual_notes(cur_q["stem"]),
                    "options": [
                        {"key": opt["key"], "text": strip_manual_notes(opt["text"])}
                        for opt in cur_q["options"]
                    ],
                    "answer": cur_q["answer"],
                    "explanation": cur_q["explanation"],
                }
            )
            cur_q = None
            continue

        m_stem = STEM_RE.match(raw)
        if m_stem and cur_q is None:
            cur_q = {
                "num": int(m_stem.group(1)),
                "chapter": cur_chapter,
                "stem": m_stem.group(2).strip(),
                "options": [],
            }
            continue

        if cur_q is not None and OPTION_LINE_RE.match(raw):
            parts = [p.strip() for p in re.split(r"\t+", raw) if p.strip()]
            for part in parts:
                m_opt = OPTION_ITEM_RE.match(part)
                if not m_opt:
                    raise ValueError(f"Unparsed option segment at para {i}: {part!r}")
                cur_q["options"].append(
                    {"key": m_opt.group(1).upper(), "text": m_opt.group(2).strip()}
                )
            continue

        raise ValueError(f"Unexpected paragraph at {i}: {raw!r}")

    if cur_q is not None:
        raise ValueError(f"Document ended with unfinished question: {cur_q}")

    return questions


def main() -> None:
    project_root = Path(__file__).resolve().parents[1]
    docx_path = project_root.parent / "习思想作业题库.docx"
    out_path = project_root / "src" / "data" / "questions.json"

    if not docx_path.exists():
        raise FileNotFoundError(f"Source docx not found: {docx_path}")

    questions = parse_docx(docx_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(questions, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    single_count = sum(1 for q in questions if q["type"] == "single")
    multiple_count = sum(1 for q in questions if q["type"] == "multiple")
    chapters = list(dict.fromkeys(q["chapter"] for q in questions))
    print(
        f"Parsed {len(questions)} questions "
        f"(single: {single_count}, multiple: {multiple_count}, chapters: {len(chapters)}) -> {out_path}"
    )


if __name__ == "__main__":
    main()
