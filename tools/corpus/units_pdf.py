"""Unit records for pdf.py: svg_to_pdf on hand-written SVG and on the SVG of corpus cases.

Hand-written cases keep the whole uncompressed PDF (latin-1 text, so every byte is one character). Corpus
cases (spec and example ``out.svg`` files) keep the sha256 and length of the uncompressed PDF, which already
contains an md5 of its own content. A few cases also keep the compressed PDF as hex, to see whether zlib in
TypeScript and in Python agree byte for byte.
"""
from __future__ import annotations

import hashlib
import warnings
import zlib


def svg(body, width=200, height=100, defs=""):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}"><defs>{defs}</defs>{body}</svg>'
    )


MARKER = (
    '<marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="9" markerHeight="9" '
    'orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#123456"/></marker>'
)
SHADOW = ('<filter id="shadow"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#000000" '
          'flood-opacity="0.4"/></filter>')
R5 = '<rect width="5" height="5" fill="#000000"/>'

CASES = [
    ("empty", svg("")),
    ("rect_fill_stroke", svg('<rect x="10" y="20" width="30" height="40" fill="#FF0000" stroke="#0000FF" stroke-width="2"/>')),
    ("fill_and_stroke_only", svg('<rect width="5" height="5" fill="#000000"/><line x1="0" y1="0" x2="9" y2="9" fill="none" stroke="#000000" stroke-width="1"/>')),
    ("no_paint", svg('<rect width="5" height="5" fill="none"/>')),
    ("rounded_rect", svg('<rect x="0" y="0" width="20" height="10" rx="50" fill="#000000"/>')),
    ("rounded_rect_ry", svg('<rect x="3" y="4" width="20.5" height="10.25" rx="2.5" ry="1" fill="#abc" stroke="navy"/>')),
    ("percent", svg('<rect width="100%" height="100%" fill="#FFFFFF"/>')),
    ("shapes", svg(
        '<circle cx="50" cy="50" r="10" fill="#000000"/><ellipse cx="50" cy="50" rx="20" ry="5" fill="#000000"/>'
        '<polyline points="0,0 5,5 10,0" fill="none" stroke="#000000" stroke-width="1"/>'
        '<polygon points="0,0 5,5 10,0" fill="#000000"/>')),
    ("path_arc", svg('<path d="M 0 0 h 10 v 10 A 5 5 0 0 1 0 10 z" fill="#000000"/>')),
    ("dash_cap_join", svg('<path d="M 0 0 L 9 9" fill="none" stroke="#000000" stroke-width="1" stroke-dasharray="6,4" stroke-linecap="round" stroke-linejoin="round"/>')),
    ("odd_dash", svg('<path d="M 0 0 L 9 9" fill="none" stroke="#000000" stroke-dasharray="3"/>')),
    ("fill_opacity", svg('<rect width="5" height="5" fill="#000000" fill-opacity="0.25"/>')),
    ("stroke_opacity", svg('<rect width="5" height="5" fill="#00f" stroke="#f00" stroke-opacity="0.333333" opacity="0.7"/>')),
    ("group_opacity", svg('<g opacity="0.5"><rect width="5" height="5" fill="#000000"/><rect x="2" width="5" height="5" fill="#000000"/></g>')),
    ("transforms", svg('<g transform="translate(10, 20) scale(2)"><rect width="5" height="5" fill="#000000"/></g>'
                       '<g transform="rotate(30) translate(5)"><rect width="5" height="5" fill="#000000"/></g>'
                       '<g transform="rotate(45 10 10)"><rect width="5" height="5" fill="#000000"/></g>'
                       '<g transform="matrix(1 0.5 0 1 3 4)"><rect width="5" height="5" fill="#000000"/></g>')),
    ("viewbox_offset", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 100 50" width="300" height="150">' + R5 + '</svg>'),
    ("marker_end", svg('<path d="M 10 10 L 10 60" fill="none" stroke="#000000" stroke-width="2" marker-end="url(#arrow)"/>', defs=MARKER)),
    ("marker_start", svg('<path d="M 10 10 L 60 10" fill="none" stroke="#000000" stroke-width="1" marker-start="url(#arrow)"/>', defs=MARKER)),
    ("marker_curve", svg('<path d="M 0 0 C 50 0, 100 0, 100 50" fill="none" stroke="#000000" stroke-width="1" marker-end="url(#arrow)"/>', defs=MARKER)),
    ("shadow", svg('<g filter="url(#shadow)"><rect x="50" y="20" width="40" height="30" fill="#FFFFFF"/></g>', defs=SHADOW)),
    ("shadow_nested", svg('<g filter="url(#shadow)"><g transform="translate(3 4)"><circle cx="20" cy="20" r="9" fill="#ccc"/>'
                          '<path d="M 0 0 L 9 0 L 9 9 z" fill="none" stroke="#000"/></g></g>', defs=SHADOW)),
    ("shadow_unfilled", svg('<g filter="url(#shadow)"><rect width="9" height="9" fill="none" stroke="#000000"/></g>', defs=SHADOW)),
    ("text", svg('<text x="10" y="30" fill="#000000" font-family="Helvetica, sans-serif" font-size="12">Hi (x)</text>')),
    ("text_bold", svg('<text x="0" y="10" font-size="10" font-weight="700">a</text>')),
    ("text_bold_italic", svg('<text x="0" y="10" font-size="10" font-weight="bold" font-style="italic">a</text>')),
    ("text_serif", svg('<text x="0" y="10" font-size="10" font-family="\'STIX Two Text\', Times, serif" font-weight="700">a</text>')),
    ("text_serif_italic", svg('<text x="0" y="10" font-size="10" font-family="\'STIX Two Text\', Times, serif" font-style="italic">a</text>')),
    ("text_mono", svg('<text x="0" y="10" font-size="10" font-family="Menlo, monospace">a</text>')),
    ("text_middle", svg('<text x="100" y="50" font-size="20" text-anchor="middle">Hello</text>')),
    ("text_end", svg('<text x="100" y="50" font-size="20" text-anchor="end">Hello</text>')),
    ("text_length", svg('<text x="5" y="50" font-size="20" xml:space="preserve" textLength="35.5" lengthAdjust="spacingAndGlyphs">Hello</text>')),
    ("text_serif_length", svg('<text x="0" y="50" font-size="2048" font-family="Times, serif" textLength="1479">A</text>')),
    ("tspans", svg('<text x="50" y="20" font-size="10" text-anchor="start"><tspan x="50" dy="0">one</tspan> <tspan x="50" dy="12">two</tspan></text>')),
    ("whitespace_collapsed", svg('<text x="0" y="9" font-size="9">  a   b </text>')),
    ("whitespace_preserved", svg('<text x="0" y="9" font-size="9" xml:space="preserve"> a  b</text>')),
    ("latin1_symbol", svg('<text x="0" y="20" font-size="10">5° a → b − π</text>')),
    ("symbol_greek", svg('<text x="0" y="20" font-size="10" font-weight="bold" font-style="italic">αβγ ∑ ∫ ≤ ≥ ∞</text>')),
    ("cp1252_specials", svg('<text x="0" y="20" font-size="10">€ ‚ „ … † ‡ ˆ ‰ Š ‹ Œ Ž ‘ ’ “ ” • – — ˜ ™ š › œ ž Ÿ</text>')),
    ("unsupported_char", svg('<text x="0" y="20" font-size="10">a漢</text>')),
    ("text_no_fill", svg('<text x="0" y="9" fill="none">a</text>')),
    ("text_opacity", svg('<text x="0" y="9" font-size="9" fill-opacity="0.5" opacity="0.5">a</text>')),
    ("entities", svg('<text x="0" y="9" font-size="9">a &amp; b &lt; c &#233; &#x4E2D;</text>')),
    ("inherited_style", svg('<g fill="#336699" stroke="#cc0000" stroke-width="3"><rect width="9" height="9"/>'
                            '<g stroke="none"><circle cx="20" cy="20" r="4"/></g></g>')),
    ("colour_short", svg('<rect width="1" height="1" fill="#F80"/>')),
    ("colour_rgb", svg('<rect width="1" height="1" fill="rgb(255, 0, 0)"/>')),
    ("colour_named", svg('<rect width="1" height="1" fill="navy"/>')),
    ("size_only", '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="5" height="5" fill="red"/></svg>'),
    ("comment_and_title", svg('<title>t</title><desc>d</desc><!-- c --><rect width="5" height="5" fill="#000"/>')),
]

TITLED = [("title_ascii", svg(""), "Demo"), ("title_utf16", svg(""), "Größe"), ("title_astral", svg(""), "a\U0001F600b"),
          ("title_parens", svg(""), "a(b)c\\d")]

ERRORS = [
    ("image", svg("<image/>")),
    ("clip_path", svg('<rect width="1" height="1" clip-path="url(#c)"/>')),
    ("gradient", svg('<rect width="1" height="1" fill="url(#grad)"/>')),
    ("skew", svg('<g transform="skewX(3)"/>')),
    ("marker_bad_ref", svg('<path d="M 0 0 L 1 1" marker-end="arrow"/>')),
    ("marker_undefined", svg('<path d="M 0 0 L 9 9" stroke="#000000" marker-end="url(#nope)"/>')),
    ("filter_undefined", svg('<g filter="url(#nope)"/>')),
    ("a_in_text", svg('<text x="0" y="0"><a>x</a></text>')),
    ("nested_tspan", svg('<text x="0" y="0"><tspan><tspan>x</tspan></tspan></text>')),
    ("malformed", "<svg"),
    ("not_svg", "<html/>"),
    ("no_size", '<svg xmlns="http://www.w3.org/2000/svg"/>'),
    ("zero_area", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 5"/>'),
    ("bad_number", svg('<rect width="abc" height="1"/>')),
    ("bad_path", svg('<path d="M 0 0 Q"/>')),
    ("odd_points", svg('<polygon points="1,2,3"/>')),
    ("negative_dash", svg('<path d="M 0 0 L 9 9" stroke="#000" stroke-dasharray="-1 2"/>')),
    ("two_filter_children", svg("", defs='<filter id="f"><feDropShadow/><feDropShadow/></filter>')),
    ("rgb_percent", svg('<rect width="1" height="1" fill="rgb(10%, 0, 0)"/>')),
    ("bad_attribute", svg('<rect width="1" height="1" rotate="3"/>')),
]


def run(text, **kw):
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        try:
            from diagrams_as_code.pdf import svg_to_pdf
            data = svg_to_pdf(text, **kw)
            return {"out": data, "warnings": [str(w.message) for w in caught]}
        except Exception as exc:  # noqa: BLE001
            return {"error": type(exc).__name__, "message": str(exc)}


def export(ctx) -> dict:
    from diagrams_as_code import pdf as P

    records = []
    for name, text in CASES:
        r = run(text, compress=False)
        rec = {"name": name, "svg": text}
        if "out" in r:
            rec["pdf"] = r["out"].decode("latin-1")
            rec["warnings"] = r["warnings"]
        else:
            rec.update(r)
        records.append(rec)
    titled = []
    for name, text, title in TITLED:
        r = run(text, title=title, compress=False)
        titled.append({"name": name, "svg": text, "title": title, "pdf": r["out"].decode("latin-1")})
    errors = []
    for name, text in ERRORS:
        r = run(text, compress=False)
        assert "error" in r, name
        errors.append({"name": name, "svg": text, "error": r["error"], "message": r["message"]})

    # compress=True: the whole file as hex, to compare zlib output across implementations
    compressed = []
    for name, text in CASES[:3] + [c for c in CASES if c[0] in ("text", "shadow", "latin1_symbol")]:
        r = run(text, producer="p", title="t")
        compressed.append({"name": name, "svg": text, "pdf_hex": r["out"].hex()})

    gallery = []
    sources = sorted((ctx.out / "specs").glob("*/out.svg"))
    seen = set()
    for p in sorted((ctx.out / "examples").glob("*/*/out.svg")):
        if p.parent.parent.name in seen:
            continue
        seen.add(p.parent.parent.name)
        sources.append(p)
    for p in sources:
        rel = str(p.parent.relative_to(ctx.out))
        text = p.read_text(encoding="utf-8")
        r = run(text, title=p.parent.name, compress=False)
        if "out" in r:
            gallery.append({"case": rel, "sha256": hashlib.sha256(r["out"]).hexdigest(), "length": len(r["out"]),
                            "warnings": r["warnings"]})
        else:
            gallery.append({"case": rel, "error": r["error"], "message": r["message"]})

    ctx.write_json("units/pdf.json", {
        "cases": records, "titled": titled, "errors": errors, "compressed": compressed, "gallery": gallery,
        "elements": sorted(P.ELEMENTS), "attributes": sorted(P.ATTRIBUTES), "px_to_pt": P.PX_TO_PT,
        "zlib": zlib.ZLIB_VERSION,
    })
    return {"cases": len(records), "errors": len(errors), "gallery": len(gallery)}
