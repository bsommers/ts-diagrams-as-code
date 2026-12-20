"""Unit records for the text subsystem: metrics, wrap_text, rich text, math typesetting."""
from __future__ import annotations

import ast
import itertools
import unicodedata
from pathlib import Path

SIZES = [1.0, 8.0, 10.0, 12.0, 13.0, 14.5, 16.0, 20.0, 100.0]

WIDTH_STRINGS = [
    "", " ", "a", "iiii", "mmmm", "Hello", "Hello, World!", "The quick brown fox jumps over the lazy dog",
    "0123456789", "~!@#$%^&*()_+{}|:\"<>?", "WWWW", "illi", "  two  spaces  ",
    "caf\u00e9 cr\u00e8me br\u00fbl\u00e9e \u00fc\u00f1\u00ee\u00e7\u00f8d\u00e9", "\u00a0nbsp\u00a0", "\u00ad",
    "\u6f22\u5b57", "\u65e5\u672c\u8a9e\u306e\u30c6\u30ad\u30b9\u30c8", "\ud55c\uae00 \ud14d\uc2a4\ud2b8", "\uff21\uff22\uff23 fullwidth",
    "e\u0301", "a\u0300\u0301\u0302", "\u0301", "n\u0303o\u0308", "\u0e01\u0e34",
    "\U0001f600", "\U0001f468\u200d\U0001f469\u200d\U0001f467", "smile \U0001f642 ok", "\u2764\ufe0f", "\U0001f1fa\U0001f1f8",
    "\u03b1\u03b2\u03b3 \u0394\u03a9", "\u041f\u0440\u0438\u0432\u0435\u0442", "\u05e9\u05dc\u05d5\u05dd", "\u0645\u0631\u062d\u0628\u0627",
    "\u2192 \u2190 \u2191 \u2193 \u2022 \u2026 \u2013 \u2014", "\u00b1\u00d7\u00f7\u2260\u2264\u2265\u221e", "\u0000\u0007\t\n",
    "\U00010000\U0010ffff", "\u200b\u200c\u200d\u2060\ufeff", "\u3000\u2003",
]


def _cps():
    # every code point of the BMP below U+3000, plus samples across the rest (no surrogates)
    out = list(range(0, 0x3000))
    out += [cp for cp in range(0x3000, 0x110000, 61) if not 0xD800 <= cp < 0xE000]
    out += [0xFFFF, 0x10FFFF, 0x1F600, 0x20000, 0x2FFFF, 0xFF21, 0xFF5E, 0xFFE6, 0x303F, 0x3041, 0xAC00, 0xD7A3]
    return sorted(set(out))


def _widths() -> dict:
    from diagrams_as_code.text.metrics import char_width, text_width

    chars = [[cp, char_width(chr(cp)), char_width(chr(cp), True)] for cp in _cps()]
    texts = []
    for s in WIDTH_STRINGS:
        for size in SIZES:
            for bold in (False, True):
                texts.append({"text": s, "size": size, "bold": bold, "w": text_width(s, size, bold)})
    # all printable ASCII pairs at one size
    pairs = []
    for a, b in itertools.product(map(chr, range(32, 127)), repeat=2):
        pairs.append([a + b, text_width(a + b, 13.0), text_width(a + b, 13.0, True)])
    return {"chars": chars, "texts": texts, "pairs": pairs}


def _predicates() -> dict:
    """Unicode predicate checks: counts over the full range and a sample."""
    counts = {"isspace": 0, "isalpha": 0, "isdigit": 0, "combining": 0, "wide": 0, "small_upper": 0}
    sample = []
    for cp in range(0x110000):
        if 0xD800 <= cp < 0xE000:
            continue
        ch = chr(cp)
        flags = [
            ch.isspace(), ch.isalpha(), ch.isdigit(), unicodedata.combining(ch) != 0,
            unicodedata.east_asian_width(ch) in ("W", "F"),
            (ch.upper() if (ch.islower() and ch.upper() != ch and len(ch.upper()) == 1) else None),
        ]
        for k, f in zip(counts, flags):
            counts[k] += 1 if f else 0
        if cp < 0x300 or cp % 37 == 0 or (any(flags) and cp % 11 == 0):
            if True:
                sample.append([cp, *[1 if f is True else (0 if f is False else f) for f in flags[:5]],
                               ord(flags[5]) if flags[5] else None])
    return {"counts": counts, "sample": sample, "version": unicodedata.unidata_version}


WRAP_TEXTS = [
    "", "   ", "Hello", "Hello World", "A very long label that needs wrapping",
    "Supercalifragilisticexpialidocious word", "a b c d e f g h i j k l m n o p", "  leading and trailing  ",
    "tabs\tand\nnewlines  mixed", "caf\u00e9 \u00fcber \u00f1and\u00fa", "\u6f22\u5b57 \u65e5\u672c\u8a9e \u30c6\u30ad\u30b9\u30c8",
    "emoji \U0001f600\U0001f600\U0001f600 here", "no\u00a0break\u3000ideographic space", "one",
    "exactly fifteen", "exactly fifteen!", "exactly fifteen!!", "x" * 30, "short words in a row to pack",
    "Hardware Security Key", "API Gateway", "Load Balancer", "Primary Database Replica",
]


def _wrap() -> list:
    from diagrams_as_code.metrics import wrap_text

    out = []
    for t in WRAP_TEXTS:
        for mc in (0, 1, 5, 10, 15, 20, 40):
            out.append({"text": t, "max_chars": mc, "lines": wrap_text(t, mc)})
        out.append({"text": t, "max_chars": None, "lines": wrap_text(t)})
    return out


PARSE_SOURCES = [
    "", "plain", "a **b** *c* $x_i$ d", "Under $50k Budget", "costs $5 and $10", "2 * 3 * 4", "a * b", "C**",
    "snake_case_name", "100%", "A & B < C", r"a\nb" + "\nc", r"\$x\$ and \*y\*", r"\\ backslash", "**bold *nested italic* bold**",
    "*italic **nested bold** italic*", "**unclosed bold", "*unclosed italic", "** spaced **", "* spaced *", "***triple***",
    "$ spaced $", "$x$$y$", "$x\n$", "$a\\$b$", r"$\nabla f$ and \n new line", r"line one\nline two\nline three", "trailing\n",
    "\n\nleading", "**a**\n**b**", "*a\nb*", "caf\u00e9 **\u00fcber** *\u00f1* $\\alpha$", "\U0001f600 **\U0001f600** $x$ *\U0001f600*",
    "\u6f22\u5b57**\u592a**\u5b57", "\\", "ends with backslash \\", r"\*", r"\**x**", "a * b * c * d", "x**2 + y**2", "2*3 and 4*5",
    "$", "$$", "$a", "a$", "price: $5", "**bold** and $\\frac{a}{b}$ and *it*",
]


def _span(sp):
    return [sp.kind, sp.text, sp.bold, sp.italic]


def _parse() -> list:
    from diagrams_as_code.text import has_markup, parse_markup

    return [{"src": s, "lines": [[_span(sp) for sp in ln] for ln in parse_markup(s)], "has_markup": has_markup(s)}
            for s in PARSE_SOURCES]


def _box(b) -> dict:
    return {"w": b.width, "h": b.height, "d": b.depth, "g": [[g.cp, g.x, g.y, g.size] for g in b.glyphs]}


def _run(r):
    from diagrams_as_code.text.rich import MathRun

    if isinstance(r, MathRun):
        return {"t": "math", "w": r.width, "box": _box(r.box)}
    return {"t": "text", "text": r.text, "w": r.width, "size": r.size, "bold": r.bold, "italic": r.italic}


def _block(b) -> dict:
    return {
        "lines": [{"runs": [_run(r) for r in ln.runs], "w": ln.width, "ascent": ln.ascent, "depth": ln.depth,
                   "height": ln.height} for ln in b.lines],
        "w": b.width, "h": b.height, "is_plain": b.is_plain, "baselines": b.baselines(10.0),
    }


def _math_error(exc) -> dict:
    return {"error": str(exc), "type": type(exc).__name__}


def _strings_from_examples(py_repo: Path) -> tuple[list[str], list[str]]:
    """Every string constant in the examples with markup, and every math span in them."""
    from diagrams_as_code.text import has_markup, parse_markup

    marked: list[str] = []
    maths: list[str] = []
    seen_m: set[str] = set()
    seen_s: set[str] = set()
    for path in sorted((py_repo / "examples").rglob("*.py")):
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        for node in ast.walk(tree):
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and "$" in node.value:
                s = node.value
                if s in seen_s or len(s) > 400:
                    continue
                seen_s.add(s)
                try:
                    lines = parse_markup(s)
                except Exception:
                    continue
                if has_markup(s):
                    marked.append(s)
                for ln in lines:
                    for sp in ln:
                        if sp.kind == "math" and sp.text not in seen_m:
                            seen_m.add(sp.text)
                            maths.append(sp.text)
    return marked, maths


def _math_sources() -> list[str]:
    from diagrams_as_code.text import math as m

    out: list[str] = [
        # basics
        "x", "E", "f", "h", "H", "x2", "0123456789", "xyz ABC", "a_i", "x_{t+1}", "e^{-st}", "x^2", "x_i^2", "x_{i}^{2}",
        "x^2_i", "{ab}", "{a}{b}", "{}", r"\{ \}", r"\|", r"\Vert x \Vert", "+ - * / = < > ( ) [ ] | , ; : ! ' .",
        "a+b", "a-b", "-a", "b-a", "a=b", "a<b", "a>b", "a,b", "a;b", "(a)", "[a]", "f(x)", "f'(x)", "f''", "x'",
        "a + -b", "a = -b", "(-a)", ", -a", "a \\times -b", "a*b", "a/b", "n!", "x?", "~", "a~b", "a b", "a  b",
        "E_t", "E_{t+1}", "t+1", "a_b_c", "a^b^c", "_a", "^a", "x_{a_b}", "x^{a^b}", "x_{a^{b_c}}", "x_{a_{b_{c}}}",
        "\u03b1\u03b2\u03b3", "\u03c9", "\u00e9", "\u2211", "\u4e2d", "\u0394x", "a\u00b2", "\u221e",
        # text and fonts
        r"\mathrm{safe}", r"\text{safe}", r"\textrm{safe}", r"\mathbf{R}", r"\textbf{R}", r"\mathit{max}", r"\operatorname{rank}",
        r"\mathbb{R}", r"\mathbb{N}", r"\mathbb{Z}", r"\mathbb{Q}", r"\mathbb{C}", r"\mathbb{X}", r"\mathrm{a b}",
        r"\mathrm{a\_b}", r"\mathrm{a\ b}", r"\mathbf{abc XYZ 123}", r"\mathit{12 ab}", r"\mathrm{\alpha}",
        r"\mathrm", r"\mathrm x", r"\mathrm{x", r"\operatorname{arg}\min", r"\text{if } x > 0",
        # structure and errors
        r"\frac{a}{b}", r"\dfrac{1}{2}", r"\tfrac{x}{y}", r"\frac{a+b}{c-d}", r"\frac{\frac{a}{b}}{c}", r"\frac{a}{\frac{b}{c}}",
        r"\frac{1}{x^2}", r"\frac ab", r"\frac 1 2", r"\frac{a}", r"\frac", r"\sqrt{x}", r"\sqrt{b^2 - 4ac}", r"\sqrt[3]{x}",
        r"\sqrt[n]{x^2+1}", r"\sqrt x", r"\sqrt[3 x", r"\sqrt", r"\sqrt{\frac{a}{b}}", r"\sqrt{\sqrt{x}}", r"\sqrt[\alpha]{\beta}",
        r"\binom{n}{k}", r"\binom{n}{k} = \frac{n!}{k!(n-k)!}", r"\binom{a}", r"\bar x", r"\bar{x}", r"\overline{AB}", r"\bar",
        r"\overline{\frac{a}{b}}", r"\overline{x}", r"\hat{x}", r"\tilde{y}", r"\dot{a}", r"\ddot{a}", r"\vec{v}", r"\grave{e}",
        r"\widehat{abc}", r"\widetilde{abc}", r"\hat x", r"\vec{AB}", r"\hat", r"\acute{e}", r"\check{x}", r"\breve{x}",
        r"\mathcal{L}", r"\begin{matrix}", r"\over", r"\unknown", r"}", r"{", r"a}", r"a{", r"\\", "\\", "x_", "x^", "x_{",
        r"\ce{H2O}", r"\ce{Ca(OH)2}", r"\ce{NH4+}", r"\ce{SO4^2-}", r"\ce{Fe^3+}", r"\ce{2H2 + O2 -> 2H2O}", r"\ce{A <=> B}",
        r"\ce{Na+ + Cl-}", r"\ce{[Fe(CN)6]^4-}", r"\ce{CO2}", r"\ce{x^{2+}}", r"\ce{x^{2+}", r"\ce", r"\ce{H2O",
        r"\ce{C6H12O6}", r"\ce{CH3COOH}", r"\ce{Ag+ + Cl- -> AgCl v}", r"\ce{H+}", r"\ce{OH-}", r"\ce{(NH4)2SO4}",
        r"\rightleftharpoons", r"\rightleftarrows", r"A \rightleftharpoons B",
        # big operators, limits
        r"\sum_{i=1}^{n} x_i", r"\bigcap_{k} \Omega_k", r"\sum\nolimits_{i} x_i", r"\int\limits_0^1 f", r"\int_0^1 f(x) dx",
        r"\prod_{i} a_i", r"\coprod_i X_i", r"\oint_C F", r"\bigcup_k A_k", r"\bigwedge_i p_i", r"\bigvee_i p_i", r"\sum", r"\sum^n",
        r"\sum_{a}^{b}", r"\sum_a", r"\lim_{x \to 0} f(x)", r"\min_x f(x)", r"\max_{x \in X} g", r"\sup_t", r"\inf_t", r"\limsup_n a_n",
        r"\liminf_n a_n", r"\argmax_\theta L", r"\argmin_w \|w\|", r"\det A", r"\det_x", r"\gcd(a,b)", r"\Pr(A)", r"\Pr_x(A)",
        r"\cos^2 \theta", r"\sin^{-1} x", r"\log_2 n", r"\ln x", r"\exp(x)", r"\tan\theta", r"\sinh x", r"\arcsin x", r"\deg p",
        r"\dim V", r"\ker T", r"\hom(A,B)", r"\arg\max", r"\lg n", r"\cot x", r"\sec x", r"\csc x", r"\coth x", r"\cosh x", r"\tanh x",
        r"\arccos x", r"\arctan x", r"\lim_{n\to\infty} a_n",
        # spaces
        r"a\,b", r"a\:b", r"a\;b", r"a\!b", r"a\ b", r"a\quad b", r"a\qquad b", r"\left( x \right)", r"\displaystyle x", r"\textstyle x",
        r"a \limits b", r"x\nolimits", r"\limits", r"a~~b",
        # misc
        r"\Pi(E_t, E_{t+1}) \to \{\mathrm{allow}, \mathrm{deny}\}", r"\Omega_{\mathrm{safe}} = \bigcap_{k} \Omega_k",
        r"\theta \leftarrow \theta - \eta \nabla_\theta L", r"\Omega_k", r"\land", r"a_i, I", "a_i^2",
    ]
    # every command symbol, in its own formula and between letters
    for name in m.SYMBOLS:
        out.append("\\" + name)
        out.append("a\\" + name + " b")
    for name in m.FUNCTIONS:
        out.append("\\" + name + " x")
        out.append("\\" + name + "_a^b x")
    for name in m._ACCENTS:
        out.append("\\" + name + "{x}")
        out.append("\\" + name + "{xy+z}")
    # relations / binary mixes
    for a, b in itertools.product(["x", "+", "=", ",", "(", ")", r"\sum", r"\cap", r"\leq", ".", "!"], repeat=2):
        out.append(f"a {a} {b} c")
    # greek typed directly
    out.append("".join(chr(c) for c in range(0x3b1, 0x3ca)))
    out.append("".join(chr(c) for c in range(0x391, 0x3aa)))
    return out


def export(ctx) -> dict:
    from diagrams_as_code.text import MathError, TextStyle, layout, measure, typeset
    from diagrams_as_code.text import math as m
    from diagrams_as_code.text import _math_glyphs

    from diagrams_as_code import metrics as top_metrics

    marked, ex_math = _strings_from_examples(ctx.py_repo)
    math_srcs = _math_sources()
    seen = set(math_srcs)
    math_srcs += [s for s in ex_math if s not in seen]

    # math typesetting
    math_cases = []
    for src in math_srcs:
        for size in (13.0, 16.0):
            rec = {"src": src, "size": size}
            try:
                rec["box"] = _box(typeset(src, size))
            except Exception as exc:  # MathError and anything unexpected, recorded as is
                rec.update(_math_error(exc))
            math_cases.append(rec)
    # a couple more sizes on a spread of constructs
    for src in [r"\frac{a}{b}", r"\sqrt[3]{x}", r"\sum_{i=1}^{n} x_i", r"\binom{n}{k}", r"\hat{x}", r"\ce{H2O}", "x_i^2", r"\bar{AB}"]:
        for size in (1.0, 7.5, 9.0, 24.0, 100.0):
            math_cases.append({"src": src, "size": size, "box": _box(typeset(src, size))})

    glyph_checks = []
    for cp in sorted(_math_glyphs.GLYPHS)[::7] + [0x2212, 0x221a, 0x28, 0x29, 0x1D465]:
        glyph_checks.append({"cp": cp, "available": m.glyph_available(cp), "path": m.glyph_path(cp),
                             "adv13": m.glyph_advance(cp, 13.0), "adv9": m.glyph_advance(cp, 9.5)})
    glyph_checks.append({"cp": 0x1F600, "available": m.glyph_available(0x1F600)})

    # layout
    styles = [
        TextStyle(), TextStyle(size=10), TextStyle(size=16, bold=True), TextStyle(size=12, italic=True),
        TextStyle(size=14, bold=True, italic=True, line_height=1.5), TextStyle(size=11, weight=600),
        TextStyle(size=12, bold=True, weight=500), TextStyle(size=13, small_caps=True),
        TextStyle(size=13, small_caps=True, bold=True, italic=True),
    ]
    layout_sources = list(PARSE_SOURCES[:30]) + [
        "Hello World", "The quick brown fox jumps over the lazy dog near the river bank", "a Supercalifragilistic b",
        "one\ntwo lines", "Valid($a_i, I$) holds", r"$\bigcap_{k} \Omega_k$", "Hardware Security Key", "Hardware Security Key Manager",
        "**Policy**\\n$\\Pi(E_t, E_{t+1}) \\to \\{\\mathrm{allow}, \\mathrm{deny}\\}$",
        "Valid$(a_i, I)$ = Provenance$(a_i, I) \\land$ Capability$(a_i, I)$\n*holds for every action* $a_i$",
        "Small Caps Text with MIXED case 123 and \u00e9\u00e8 \u00df \u01c6", "\u6f22\u5b57 mixed \u65e5\u672c\u8a9e wrapping text here", "a  b   c",
        "  leading spaces", "trailing spaces  ", "$x$ $y$ $z$", "$x$$y$", r"bad $\unknown$ here", r"$\frac{a}{b}$ over $\sqrt{c}$ and more words to wrap",
        "<tag> & \"quote\" 'single'", "emoji \U0001f600 text", "$\\sum_{i=1}^{n} x_i$ then words and more words after the sum to force wrapping",
        "", "\n", " ", "x" * 60, "word " * 20,
    ] + marked[::5][:40]
    layout_cases = []
    for k, src in enumerate(layout_sources):
        for si, style in enumerate(styles):
            if si > 1 and k % 3 != si % 3:
                continue
            for mw in ((None, 60.0, 120.0, 200.0) if si == 0 else (None, 120.0)):
                rec = {"src": src, "style": si, "max_width": mw}
                try:
                    block = layout(src, style, mw)
                    rec["block"] = _block(block)
                    rec["measure"] = list(measure(src, style, mw))
                    svgs = []
                    variants = ((("middle", "middle", False), ("end", "bottom", True)) if si == 0 and mw in (None, 120.0)
                                else (("start", "top", False),))
                    for anchor, valign, precise in variants:
                        svgs.append({"anchor": anchor, "valign": valign, "precise": precise,
                                     "svg": block.to_svg(100.5, 50.25, anchor=anchor, valign=valign, fill="#123456",
                                                         precise=precise, indent="  ")})
                    if si == 0 and mw is None and not any(r["t"] == "math" for ln in rec["block"]["lines"] for r in ln["runs"]):
                        svgs.append({"anchor": "middle", "valign": "middle", "precise": False, "family": "Fira \"Sans\" & <Co>",
                                     "svg": block.to_svg(0.0, 0.0, font_family="Fira \"Sans\" & <Co>")})
                    rec["svgs"] = svgs
                except Exception as exc:
                    rec.update(_math_error(exc))
                layout_cases.append(rec)

    style_defs = [{"size": s.size, "bold": s.bold, "italic": s.italic, "line_height": s.line_height,
                   "weight": s.weight, "small_caps": s.small_caps} for s in styles]
    scaled = TextStyle(size=9, bold=True).scaled(17)

    data = {
        "python": __import__("platform").python_version(),
        "widths": _widths(),
        "predicates": _predicates(),
        "wrap": _wrap(),
        "parse": _parse(),
        "math": math_cases,
        "glyphs": glyph_checks,
        "styles": style_defs,
        "layout": layout_cases,
        "scaled": {"size": scaled.size, "bold": scaled.bold},
        "constants": {"ascent": __import__("diagrams_as_code.text.metrics", fromlist=["x"]).ASCENT,
                      "descent": __import__("diagrams_as_code.text.metrics", fromlist=["x"]).DESCENT,
                      "cap_height": __import__("diagrams_as_code.text.metrics", fromlist=["x"]).CAP_HEIGHT,
                      "x_height": __import__("diagrams_as_code.text.metrics", fromlist=["x"]).X_HEIGHT,
                      "label_below_offset": top_metrics.LABEL_BELOW_OFFSET,
                      "label_below_extra": top_metrics.LABEL_BELOW_EXTRA,
                      "symbols": len(m.SYMBOLS), "functions": len(m.FUNCTIONS)},
    }
    ctx.write_json("units/text.json", data)
    return {"math": len(math_cases), "layout": len(layout_cases), "example_math": len(ex_math), "example_marked": len(marked)}
