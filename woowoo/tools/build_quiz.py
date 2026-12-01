#!/usr/bin/env python3
"""Data pro procvičovací stránku (procvicovani/index.html): po sestavení webu projde stránky, vytáhne zadání úloh
(<div class="... woo-exercise" id=…>) a jejich řešení (<details class="... woo-solution">, která hned následují),
zařadí je podle typu úlohy zápočtového testu a uloží do javascripts/quiz-data.js (window.QUIZ_DATA).

Zařazení: typové úlohy typ-T-k a testové úlohy tu-T-k mají typ T, ukázkový test ut-T typ T, úlohy navíc podle tabulky v src/16a-jak-cist.woo
(řádek „N – …“; část za „a ze sbírky“ je ze sbírky), cvičení podle tabulky CV níže.
Spouští ho tools/build_web.sh po link_terms.py:  python3 tools/build_quiz.py ../skripta/html
"""
import html, json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TYPES = {1: "Turingův stroj", 2: "Self-redukce", 3: "ILP / SAT", 4: "NP-úplnost"}

# cvičení: label -> typ (2.5 = 3.1 a 4.1–4.3 = 3.4–3.6 jsou duplicitní, cvičení 2.3 a 5.x nejsou typem testu)
CV = {**{f"cv-1-{k}": 1 for k in range(1, 6)}, "cv-2-1": 1, "cv-2-2": 1, "cv-2-4": 2, "cv-3-1": 2,
      **{f"cv-3-{k}": 4 for k in range(2, 7)}, "cv-4-4": 4, "cv-4-5": 4,
      **{f"cv-7-{k}": 3 for k in range(1, 5)}, **{f"cv-8-{k}": 3 for k in range(1, 6)}}


def un_types():
    """label úlohy navíc -> (typ, je ze sbírky) podle tabulky v 16a."""
    src = (ROOT / "src" / "16a-jak-cist.woo").read_text(encoding="utf-8")
    src = src[src.index("Typ úlohy v testu"):]
    out = {}
    for t in TYPES:
        line = re.search(rf"^\s*{t} – [^\n]*\n\s*\n\s*([^\n]*)", src, re.M).group(1)
        main, _, sb = line.partition("a ze sbírky")
        for part, from_sb in ((main, False), (sb, True)):
            labels = re.findall(r"#(un-\d+-\d+)", part)
            for a, b in re.findall(r"#(un-\d+-\d+) až \"[^\"]*\"#(un-\d+-\d+)", part):
                ch, x = a.rsplit("-", 1)
                y = int(b.rsplit("-", 1)[1])
                labels += [f"{ch}-{k}" for k in range(int(x), y + 1)]
            for lab in labels:
                out[lab] = (t, from_sb)
    return out


def balanced(s, start, tag):
    """Konec elementu <tag …> začínajícího na pozici start (vnořené tagy téhož jména se počítají)."""
    pat = re.compile(rf"<{tag}\b|</{tag}>")
    depth = 0
    for m in pat.finditer(s, start):
        depth += 1 if m.group(0).startswith(f"<{tag}") else -1
        if depth == 0:
            return m.end()
    return len(s)


def fix_links(html, page):
    """Odkazy relativní ke stránce ch-x/…html přepíše tak, aby fungovaly z procvicovani/index.html (stejná hloubka)."""
    d = page.parent.name

    def rel(u):
        if re.match(r"^(https?:|mailto:|data:|\.\./|/)", u):
            return u
        if u.startswith("#"):
            return f"../{d}/{page.name}{u}"
        return f"../{d}/{u}"

    html = re.sub(r'(href|src)="([^"]*)"', lambda m: f'{m.group(1)}="{rel(m.group(2))}"', html)
    html = re.sub(r"\\href\{([^}]*)\}", lambda m: "\\href{" + rel(m.group(1)) + "}", html)
    return html


TEX = [("\\{", "\x01"), ("\\}", "\x02"), ("\\#", "#"), ("\\notin", "∉"), ("\\in", "∈"), ("\\le", "≤"),
       ("\\ge", "≥"), ("\\neq", "≠"), ("\\varepsilon", "ε"), ("\\varphi", "φ"), ("\\dots", "…"), ("\\ldots", "…"),
       ("\\cdots", "…"), ("\\mid", "|"), ("\\cdot", "·"), ("\\times", "×"), ("\\sqcup", "⊔"), ("\\blank", "⊔"),
       ("\\to", "→"), ("\\redp", "≤p"), ("\\subseteq", "⊆"), ("\\lor", "∨"), ("\\land", "∧"), ("\\neg", "¬"),
       ("\\infty", "∞"), ("\\oplus", "⊕"), ("\\iff", "⇔"), ("\\Leftrightarrow", "⇔"), ("\\leftrightarrow", "↔"),
       ("\\Rightarrow", "⇒"), ("\\vee", "∨"), ("\\wedge", "∧"), ("\\lnot", "¬"), ("\\emptyset", "∅"), ("\\cup", "∪"),
       ("\\cap", "∩"), ("\\setminus", "∖"), ("\\leq", "≤"), ("\\geq", "≥"), ("\\ne", "≠"), ("\\NP", "NP"), ("\\PP", "P"), ("\\LL", "L"), ("\\NL", "NL"), ("\\EXP", "EXP"),
       ("\\PSPACE", "PSPACE"), ("\\coNP", "coNP"), ("\\ANO", "ANO"), ("\\NE", "NE"), ("\\qA", "q_A"), ("\\qR", "q_R"), ("\\sum", "Σ"), ("\\N", "ℕ"), ("\\ ", " "), ("\\,", " "), ("\\;", " "), ("\\quad", " ")]


def snippet(html, n=140):
    """Začátek zadání jako prostý text (pro seznam úloh), vzorce zhruba přepsané do Unicode."""
    t = re.sub(r"<[^>]+>", " ", html)
    t = t.replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
    t = re.sub(r"\\[()\[\]]", "", t)
    t = re.sub(r"\\(?:href|class)\{[^}]*\}", "", t)
    for a, b in TEX:
        t = re.sub(re.escape(a) + (r"(?![A-Za-z])" if a[-1].isalpha() else ""), lambda m: b, t)
    t = re.sub(r"\\[A-Za-z]+", "", t)
    t = t.replace("{", "").replace("}", "").replace("\x01", "{").replace("\x02", "}")
    t = re.sub(r"\s+([,.;:)])", r"\1", re.sub(r"\s+", " ", t)).strip()
    return t if len(t) <= n else t[:n].rsplit(" ", 1)[0] + " …"


def unwrap_tex(t):
    """\\href{url}{X} a \\class{c}{X} -> X (odkazy do pojmů v nadpisu kvízu nedávají smysl)."""
    out, i = [], 0
    while i < len(t):
        m = re.match(r"\\(href|class)\{", t[i:])
        if not m:
            out.append(t[i]); i += 1; continue
        j, d = i + m.end(), 1
        while d:
            d += {"{": 1, "}": -1}.get(t[j], 0); j += 1
        if t[j:j + 1] == "{":
            k, d = j + 1, 1
            while d:
                d += {"{": 1, "}": -1}.get(t[k], 0); k += 1
            t = t[:i] + t[j + 1:k - 1] + t[k:]
        else:
            i = j
    return "".join(out)


def title_of(div):
    m = re.search(r'<p class="admonition-title">(.*?)</p>', div, re.S)
    return unwrap_tex(html.unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip()) if m else ""


def main():
    site = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT.parent / "skripta" / "html")
    un = un_types()
    lv_file = ROOT / "src" / "obtiznost.json"     # štítek úlohy -> L / S / T (S = úroveň ukázkového testu)
    levels = json.loads(lv_file.read_text(encoding="utf-8")) if lv_file.exists() else {}
    items = []
    for page in sorted(site.glob("*/*.html")):
        s = page.read_text(encoding="utf-8")
        for m in re.finditer(r'<div class="admonition question woo-exercise" id="([^"]+)"', s):
            lab = m.group(1)
            if lab.startswith("typ-"):
                t, src = int(lab.split("-")[1]), "Typové úlohy"
            elif lab.startswith("tu-"):
                t, src = int(lab.split("-")[1]), "Testové úlohy"
            elif lab.startswith("ut-"):
                t, src = int(lab.split("-")[1]), "Ukázkový test"
            elif lab in un:
                t, sb = un[lab]
                src = "Sbírka" if sb else "Úlohy navíc"
            elif lab in CV:
                t, src = CV[lab], "Cvičení"
            else:
                continue
            end = balanced(s, m.start(), "div")
            div = s[m.start():end]
            sols, pos = [], end
            while True:
                n = re.match(r'\s*<details class="[^"]*woo-solution[^"]*"', s[pos:])
                if not n:
                    break
                a = pos + n.start() + len(n.group(0)) - len(n.group(0).lstrip())
                b = balanced(s, a, "details")
                sols.append(s[a:b])
                pos = b
            body = re.sub(r'^<div class="admonition question woo-exercise" id="[^"]+">', '<div class="admonition question woo-exercise">', div)
            body = re.sub(r'<p class="admonition-title">.*?</p>', "", body, count=1, flags=re.S)
            items.append({
                "id": lab, "type": t, "source": src, "title": title_of(div),
                "url": f"../{page.parent.name}/{page.name}#{lab}",
                "level": levels.get(lab, ""),
                "snippet": snippet(body),
                "task": fix_links(body, page),
                "solution": fix_links("".join(sols), page),
            })
    order = {"Typové úlohy": 0, "Testové úlohy": 1, "Ukázkový test": 2, "Cvičení": 3, "Úlohy navíc": 4, "Sbírka": 5}

    def key(it):
        nums = [int(x) for x in re.findall(r"\d+", it["id"])]
        return (it["type"], order[it["source"]], nums)

    items.sort(key=key)
    out = site / "javascripts" / "quiz-data.js"
    out.write_text("// GENEROVÁNO skriptem tools/build_quiz.py\nwindow.QUIZ_TYPES = "
                   + json.dumps(TYPES, ensure_ascii=False) + ";\nwindow.QUIZ_DATA = "
                   + json.dumps(items, ensure_ascii=False) + ";\n", encoding="utf-8")
    counts = {t: sum(1 for i in items if i["type"] == t) for t in TYPES}
    print(f"quiz: úloh {len(items)} " + ", ".join(f"typ {t}: {c}" for t, c in counts.items())
          + f"; bez obtížnosti {sum(1 for i in items if not i['level'])}")


if __name__ == "__main__":
    main()
