#!/usr/bin/env python3
"""Turn a Word-exported PDF manuscript into one Markdown post.

The 331-page 《漢書》 reading transcript was typeset in Word and exported to PDF,
so it follows Word's habits: one text block per line, 6 pt leading inside a
paragraph and 12 pt between paragraphs, the first line of a paragraph indented
22 pt, quotations indented 44 pt, headings set in 14 pt / 12 pt KaiTi–FangSong,
and images as blocks of their own. This script keys on exactly those habits.

Usage:
    python3 scripts/pdf-to-post.py --pdf MANUSCRIPT.pdf --password … \
        --out content/posts/han-shu-yan-du.md \
        --images public/uploads/2026/11/han-shu \
        --image-url /uploads/2026/11/han-shu \
        --start-page 6 --skip-pages 2,3,4,5 --title … --slug … --date …

Requires PyMuPDF and Pillow (`python3 -m pip install --user pymupdf pillow`).
"""

from __future__ import annotations

import argparse
import hashlib
import io
import os
import re
import sys

import fitz
from PIL import Image

PARAGRAPH_GAP = 9.0     # 6 pt inside a paragraph, 12 pt between
QUOTE_LEFT = 90.0       # a quotation's first line sits at 98, body at 76
RIGHT_SHORT = 440.0     # a line ending before this x closes its paragraph
FOOTER_TOP = 660.0      # printed page numbers live down here
HEADING_SIZE = 11.9     # body is 11 pt; headings are 12 pt and 14 pt
IMAGE_WIDTH = 900
IMAGE_QUALITY = 70


def clean(text: str) -> str:
    """Drop the private-use artefacts Word leaves in the text layer."""
    text = text.replace("\uFFFD", "")
    text = re.sub(r"[\uE000-\uF8FF]", "", text)
    return re.sub(r"\s+", " ", text).strip()


def escape_markdown(text: str) -> str:
    out = text.replace("\\", "\\\\")
    for ch in "`*_[]<>":
        out = out.replace(ch, "\\" + ch)
    return out


def needs_space(left: str, right: str) -> bool:
    """A line break inside Latin text swallows the word space; CJK has none."""
    return bool(re.search(r"[A-Za-z0-9,.;:!?]$", left) and re.match(r"[A-Za-z0-9]", right))


def render_line(line: dict) -> str:
    """Markdown for one PDF line, keeping bold runs as **…**."""
    parts: list[str] = []
    for span in line["spans"]:
        text = span["text"]
        if not text:
            continue
        bold = bool(span["flags"] & 16) or "Bold" in span["font"]
        safe = escape_markdown(text)
        core = safe.strip()
        if not core:
            parts.append(safe)
            continue
        lead = safe[: len(safe) - len(safe.lstrip())]
        trail = safe[len(safe.rstrip()):]
        parts.append(f"{lead}**{core}**{trail}" if bold else safe)
    return "".join(parts)


def line_size(line: dict) -> float:
    sizes = [span["size"] for span in line["spans"] if span["text"].strip()]
    return max(sizes) if sizes else 0.0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", required=True)
    parser.add_argument("--password", default="")
    parser.add_argument("--out", required=True)
    parser.add_argument("--images", required=True)
    parser.add_argument("--image-url", required=True)
    parser.add_argument("--start-page", type=int, default=1, help="1-based first page to transcribe")
    parser.add_argument("--skip-pages", default="", help="1-based pages to drop, e.g. 2,3,4,5")
    parser.add_argument("--title", required=True)
    parser.add_argument("--subtitle", default="")
    parser.add_argument("--slug", required=True)
    parser.add_argument("--date", required=True)
    parser.add_argument("--excerpt", default="")
    parser.add_argument("--tags", default="")
    parser.add_argument("--collection", default="")
    parser.add_argument("--cover", default="")
    args = parser.parse_args()

    doc = fitz.open(args.pdf)
    if doc.needs_pass and not doc.authenticate(args.password):
        print("Wrong PDF password.", file=sys.stderr)
        return 2

    skip = {int(value) for value in args.skip_pages.split(",") if value.strip()}
    os.makedirs(args.images, exist_ok=True)

    saved: dict[str, str] = {}
    figure = 0
    out: list[str] = []

    para: list[str] = []            # rendered fragments of the paragraph in progress
    para_plain = ""                 # plain text of its last line, for spacing
    in_quote = False
    previous_bottom: float | None = None
    previous_x1: float | None = None

    def flush() -> None:
        nonlocal para, para_plain, in_quote
        text = "".join(para).strip()
        if text:
            if in_quote:
                # Verse keeps its line breaks; each line needs its own marker.
                out.append("\n".join(f"> {line}" for line in text.split("\n")))
            else:
                out.append(text)
        para = []
        para_plain = ""
        in_quote = False

    def start(raw: str, plain: str, quote: bool) -> None:
        nonlocal para, para_plain, in_quote
        para = [raw]
        para_plain = plain
        in_quote = quote

    def append(raw: str, plain: str) -> None:
        nonlocal para, para_plain
        if needs_space(para_plain, plain):
            para.append(" ")
        para.append(raw)
        para_plain = plain

    for page_index in range(args.start_page - 1, doc.page_count):
        page_no = page_index + 1
        if page_no in skip:
            continue
        page = doc[page_index]
        data = page.get_text("dict")

        items: list[dict] = []
        for block in data["blocks"]:
            if block["type"] == 1:
                items.append({"kind": "image", "y": block["bbox"][1], "x": block["bbox"][0], "block": block})
                continue
            for line in block["lines"]:
                plain = clean("".join(span["text"] for span in line["spans"]))
                if not plain or line["bbox"][1] >= FOOTER_TOP:
                    continue
                items.append({"kind": "text", "y": line["bbox"][1], "x": line["bbox"][0], "line": line, "plain": plain})
        # Word left a few overlapping line boxes behind (an edited sentence sits
        # a fraction of a point above the line it belongs to), so cluster by
        # vertical band and order within the band by x.
        items.sort(key=lambda item: (round(item["y"] / 4), item["x"]))

        for item in items:
            if item["kind"] == "image":
                flush()
                block = item["block"]
                digest = hashlib.sha1(block["image"]).hexdigest()
                if digest not in saved:
                    figure += 1
                    name = f"fig-{figure:03d}.webp"
                    image = Image.open(io.BytesIO(block["image"]))
                    if image.mode not in ("RGB", "L"):
                        image = image.convert("RGB")
                    if image.width > IMAGE_WIDTH:
                        image.thumbnail((IMAGE_WIDTH, 100000), Image.LANCZOS)
                    image.save(os.path.join(args.images, name), "WEBP", quality=IMAGE_QUALITY, method=6)
                    saved[digest] = f"{args.image_url}/{name}"
                out.append(f"![插圖 {figure}]({saved[digest]})")
                previous_bottom = block["bbox"][3]
                previous_x1 = None
                continue

            line = item["line"]
            plain = item["plain"]
            x0, y0, x1, y1 = line["bbox"]
            size = line_size(line)

            if size >= HEADING_SIZE:
                flush()
                token = re.match(r"§\d+(?:\.\d+)*", plain)
                dots = token.group(0).count(".") if token else 0
                level = 2 if size >= 13.5 or dots == 0 else (3 if dots == 1 else 4)
                out.append(f"{'#' * level} {escape_markdown(plain)}")
                previous_bottom = y1
                previous_x1 = x1
                continue

            # The manuscript sets paragraphs by first-line indent alone, so a
            # line that stops short of the right margin is what closes one.
            closes = previous_x1 is not None and previous_x1 < RIGHT_SHORT
            gap = previous_bottom is not None and (y0 - previous_bottom) >= PARAGRAPH_GAP
            raw = render_line(line)
            if not para:
                start(raw, plain, x0 >= QUOTE_LEFT)
            elif in_quote and x0 >= QUOTE_LEFT and not gap:
                # Another verse line of the same quotation.
                para.append("  \n" + raw)
                para_plain = plain
            elif closes or gap or x0 >= QUOTE_LEFT:
                flush()
                start(raw, plain, x0 >= QUOTE_LEFT)
            else:
                append(raw, plain)
            previous_bottom = y1
            previous_x1 = x1

        # Nothing is flushed at the page edge: a full last line means the
        # paragraph runs on, and the next page's first line will continue it.
        previous_bottom = None

    flush()
    body = "\n\n".join(out)

    tags = [tag.strip() for tag in args.tags.split(",") if tag.strip()]
    header = ["---", f"title: {args.title}"]
    if args.subtitle:
        header.append(f"subtitle: {args.subtitle}")
    header += [
        f"slug: {args.slug}",
        "language: zh",
        f"excerpt: {args.excerpt}",
        f"createdAt: '{args.date}'",
        f"publishedAt: '{args.date}'",
        "updatedAt: ''",
        "status: published",
    ]
    if tags:
        header.append("tags:")
        header += [f"  - {tag}" for tag in tags]
    if args.collection:
        header += ["collections:", f"  - {args.collection}"]
    if args.cover:
        header.append(f"featuredImage: {args.cover}")
    header += ["visibility: public", "---", "", body, ""]

    with open(args.out, "w", encoding="utf-8") as handle:
        handle.write("\n".join(header))

    characters = len(re.sub(r"\s", "", body))
    print(f"{args.out}: {characters} characters, {figure} images, {len(out)} blocks")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
