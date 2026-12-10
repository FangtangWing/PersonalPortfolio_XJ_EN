"""Check the portfolio's local media and the approved News Today gallery."""
import hashlib
import os
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
TITLE = "media/news-today-title.png"
DESK = "media/news-today-cover.png"
CODE_IMAGES = {"news-today-layout.webp", "news-today-publish.webp"}
APPROVED_ART = {
    TITLE: "5a49d56cd3859f863ba87ba079ec71c10cc4e54c3a5df6f905db611f0eacf91a",
    DESK: "9ccfb40b04e49545101ca1a927df0bf5e7785cc83863a337f1e4052b4599f4c8",
}


class MediaCheck(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.in_news = False
        self.in_news_tab = False
        self.card = None
        self.gallery = []
        self.tab_images = []
        self.issues = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "article":
            self.in_news = attrs.get("id") == "project-news-today"
        if tag == "button":
            self.in_news_tab = attrs.get("id") == "tab-news-today"
        if self.in_news and tag == "a" and "photo-card" in attrs.get("class", "").split():
            self.card = urlsplit(attrs.get("href", "")).path.removeprefix("./")
        if tag == "img":
            src = urlsplit(attrs.get("src", "")).path.removeprefix("./")
            if self.card is not None:
                self.gallery.append((src, self.card))
            if self.in_news_tab:
                self.tab_images.append(src)
        for key in ("src", "href", "poster", "data-still", "srcset"):
            value = attrs.get(key)
            if not value:
                continue
            urls = [item.strip().split()[0] for item in value.split(",") if item.strip()] if key == "srcset" else [value]
            for url in urls:
                parsed = urlsplit(url)
                path = unquote(parsed.path).removeprefix("./")
                if parsed.netloc or parsed.scheme or not path.startswith("media/"):
                    continue
                if not (self.page.parent / path).is_file():
                    self.issues.append(f"{self.page.name}: missing media file {path}")
                if Path(path).name in CODE_IMAGES:
                    self.issues.append(f"{self.page.name}: News Today code image is referenced: {path}")

    def handle_endtag(self, tag):
        if tag == "article":
            self.in_news = False
        elif tag == "button":
            self.in_news_tab = False
        elif tag == "a":
            self.card = None


def main():
    issues = []
    for page in sorted(ROOT.glob("*.html")):
        check = MediaCheck(page)
        check.feed(page.read_text(encoding="utf-8"))
        issues.extend(check.issues)
        if page.name == "index.html":
            if check.gallery != [(TITLE, TITLE), (DESK, DESK)]:
                issues.append("News Today: the gallery and its full-size links must show the cover first, then the editing desk.")
            if check.tab_images != [TITLE]:
                issues.append("News Today: the team-project thumbnail must use the same cover as the first gallery image.")
    for name in CODE_IMAGES:
        if (ROOT / "media" / name).is_file():
            issues.append(f"News Today code image is still in the published media directory: {name}")
    for name, expected in APPROVED_ART.items():
        asset = ROOT / name
        if asset.is_file() and hashlib.sha256(asset.read_bytes()).hexdigest() != expected:
            issues.append(f"News Today: {name} differs from the color-checked artwork. Review the new image.")
    issues = list(dict.fromkeys(issues))
    for issue in issues:
        print(f"::warning::{issue}" if os.getenv("GITHUB_ACTIONS") else f"WARNING: {issue}")
    result = "\n".join(f"- {issue}" for issue in issues) or "All local media references and the News Today gallery passed."
    if summary := os.getenv("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"## Portfolio media check\n\n{result}\n")
    print(result)
    return int(bool(issues))


if __name__ == "__main__":
    sys.exit(main())
