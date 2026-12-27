#!/usr/bin/env python3
"""Turn a pitch file into two web pages.

  python3 pitch_page.py pitch.json out/

Writes  <client>-pitch.html   the page the client sees
        <client>-check.html   the same page for the agency, with the source of every fact

Stops without writing the client page when something would embarrass the agency:
a fact with no source, a missing price, a promise of results, or a placeholder.
The pages are single files. They load nothing from other websites.
"""
import base64
import hashlib
import html
import json
import mimetypes
import os
import re
import sys
import unicodedata
from urllib.parse import quote

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "assets")
KINDS = {"carousel": "Carousel", "video": "Video", "photo": "Photo post"}

PROMISES = [
    (r"\bguarantee", "guarantees something"),
    (r"\b(go|going|went) viral\b|\bvirality\b", "promises virality"),
    (r"\bwill (get|bring|give|win|grow|double|triple|boost|increase|reach|generate|drive)\b", "says a result will happen"),
    (r"\b\d[\d.,]*\s*(k|m)?\+?\s*(new |more |extra )?(followers|views|likes|leads|customers|bookings|sales)\b.{0,30}\b(in|within|by|per|a)\b", "forecasts a number"),
]
# A sentence that turns a promise down is allowed to name it.
REFUSAL = re.compile(r"\b(can(?:no|')t|cannot|won't|nobody|no one|not promise|don't promise|never promise)\b", re.I)
NEED = re.compile(r"\{need:\s*([^{}\n]{2,60})\}")
LABELS = {
    "for": "For", "asked": "The other things you mentioned", "waiting": "Ready when we have a yes", "week": "Your first week", "month": "Your first month",
    "price": "What it costs", "per": "a month", "get": "What you get", "extras": "Add when you need it", "small": "Prefer to start small?",
    "needs": "What we need from you", "count": "What we count", "next": "What happens next", "film": "What we film", "until": "This price holds until",
    "shot": "We film", "picture": "In the picture", "swipe": "Swipe, {n} slides", "video": "Video, about {length}", "photo": "Photo post",
    "yes": "Yes, let's start", "ask": "Ask a question", "drafts": "The three posts are drafts made for {client} by {agency}.",
    "honest": "We note where you are on day one and show you what changed. Nobody can honestly promise a number of followers or sales.",
}
PLACEHOLDER = re.compile(r"\b(lorem|tbd|todo|xxx+)\b|\[[^\]\n]{2,60}\]|\{(?!need:)", re.I)


# ---------- reading and checking ----------

def text_of(value):
    return value.strip() if isinstance(value, str) else ""


def walk(value, path=""):
    if isinstance(value, dict):
        for key, item in value.items():
            yield from walk(item, f"{path}.{key}" if path else key)
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from walk(item, f"{path}[{index + 1}]")
    elif isinstance(value, str):
        yield path, value


def check(p):
    stop, look = [], []
    for path in ("agency.name", "agency.email", "client.name", "title"):
        node = p
        for part in path.split("."):
            node = node.get(part) if isinstance(node, dict) else None
        if not text_of(node):
            stop.append(f"{path} is empty")
    letter = p.get("letter") or []
    if not 2 <= len(letter) <= 5:
        stop.append("letter needs two to five short paragraphs, written the way you'd talk to them")
    for i, item in enumerate(letter, 1):
        if not text_of(item.get("text")):
            stop.append(f"letter {i} is empty")
        if not text_of(item.get("source")):
            stop.append(f'letter {i} has no source: "{text_of(item.get("text"))[:60]}"')
    posts = p.get("posts") or []
    if len(posts) != 3:
        stop.append(f"a pitch shows three posts, this one has {len(posts)}")
    for i, post in enumerate(posts, 1):
        if post.get("kind") not in KINDS:
            stop.append(f"post {i}: kind must be carousel, video or photo")
        for key, name in (("opening", "opening line"), ("caption", "caption"), ("why", "reason"), ("source", "source")):
            if not text_of(post.get(key)):
                stop.append(f"post {i} has no {name}")
        words = len(text_of(post.get("opening")).split())
        if words > 12:
            look.append(f"post {i}: the opening line has {words} words, aim for nine or fewer")
        if post.get("kind") == "carousel" and not 3 <= len(post.get("slides") or []) <= 8:
            stop.append(f"post {i}: a carousel needs three to eight slides after the cover")
        if post.get("kind") == "photo" and not text_of(post.get("photo")) and not text_of(post.get("picture")):
            look.append(f"post {i}: say what the picture shows, or add the photo")
        if post.get("kind") == "video" and not post.get("shots"):
            stop.append(f"post {i}: a video needs its shots")
        for other in post.get("translations") or []:
            if not (text_of(other.get("language")) and text_of(other.get("opening")) and text_of(other.get("caption"))):
                stop.append(f"post {i}: a translation needs its language, opening and caption")
    asked = p.get("asked") or []
    if not asked:
        stop.append("asked is empty. List what the client asked for, wished for or refused, and answer each one")
    for i, item in enumerate(asked, 1):
        for key in ("ask", "source"):
            if not text_of(item.get(key)):
                stop.append(f"asked {i} has no {key}")
        if not text_of(item.get("reply")) and not text_of(item.get("where")):
            stop.append(f"asked {i} has no answer. Write a reply for the client, or say where on the page it is answered")
        elif text_of(item.get("where")):
            look.append(f'"{text_of(item.get("ask"))}" is answered in: {text_of(item["where"])}')
    gaps = [n for post in posts for _, v in walk(post) for n in NEED.findall(v)]
    if len(gaps) > 1:
        stop.append(f"the posts have {len(gaps)} gaps ({', '.join(gaps)}). Write them with what you know, keep one gap at most and ask for the rest in needs")
    waiting = p.get("waiting") or {}
    if waiting and not all(text_of(waiting.get(k)) for k in ("opening", "caption", "needs", "source")):
        stop.append("waiting needs its opening, caption, whose yes it needs and a source")
    calendar = (p.get("plan") or {}).get("calendar") or []
    if not calendar:
        stop.append("plan.calendar is empty. Say what goes out when, week by week")
    for i, item in enumerate(calendar, 1):
        if not (text_of(item.get("when")) and item.get("posts")):
            stop.append(f"plan.calendar {i} needs a time and its posts")
    if not p.get("next_steps"):
        stop.append("next_steps is empty. Say what happens after they say yes")
    price = p.get("price") or {}
    monthly = price.get("amount", price.get("monthly"))
    if isinstance(monthly, bool) or not isinstance(monthly, (int, float)) or monthly <= 0:
        stop.append("the price is missing. Work it out with price.py or ask the agency, never guess it")
    if not text_of(price.get("source")):
        stop.append("price.source is empty. Say who set the price or how it was worked out")
    if not price.get("includes"):
        stop.append("price.includes is empty")
    for path, value in walk(p):
        if path.endswith(("source", "photo", "logo")) or path.startswith("open_questions"):
            continue
        for need in NEED.findall(value):
            look.append(f"get this from the client before {path.split('.')[0]} goes out: {need.strip()}")
        if PLACEHOLDER.search(value):
            stop.append(f'{path} still has a placeholder: "{value[:70]}"')
        if path.endswith(".ask"):
            continue
        for sentence in re.split(r"(?<=[.!?])\s+|\n", value):
            what = next((w for pattern, w in PROMISES if re.search(pattern, sentence, re.I)), None)
            if what and not REFUSAL.search(sentence.replace("\u2019", "'")):
                stop.append(f'{path} {what}: "{sentence[:90]}"')
                break
    for question in p.get("open_questions") or []:
        look.append(f"still to ask: {question}")
    words = sum(len(v.split()) for path, v in walk(p) if not path.endswith(("source", "where", "photo", "logo", "kind", "day")) and not re.match(r"open_questions|labels|agency|client", path))
    if words > 850:
        look.append(f"about {words} words for the client to read. Cut it to 850 or fewer")
    if not p.get("measure"):
        look.append("nothing says what you will count each month")
    return stop, look


# ---------- colour ----------

def rgb(value, fallback):
    value = text_of(value)
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        value = fallback
    return tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))


def hexed(c):
    return "#%02x%02x%02x" % tuple(max(0, min(255, round(x))) for x in c)


def light(c):
    parts = [(x / 255) / 12.92 if x / 255 <= 0.04045 else ((x / 255 + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]


def contrast(a, b):
    hi, lo = sorted((light(a), light(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def mix(a, b, amount):
    return tuple(x + (y - x) * amount for x, y in zip(a, b))


def readable(want, on, need=4.5):
    """Move a colour towards black or white until it can be read on its background."""
    target = (0, 0, 0) if light(on) > 0.18 else (255, 255, 255)
    for step in range(21):
        c = mix(want, target, step / 20)
        if contrast(c, on) >= need:
            return c
    return target


def palette(client):
    c = client.get("colors") or {}
    main = rgb(c.get("main"), "#1f4d3a")
    accent = rgb(c.get("accent"), "#f2b544")
    paper = mix((255, 255, 255), main, 0.035)
    ink = readable(mix(main, (0, 0, 0), 0.72), paper, 12)
    return {
        "main": hexed(main), "on-main": hexed(readable(mix(main, (255, 255, 255), 0.94), main)),
        "accent": hexed(accent), "on-accent": hexed(readable(mix(main, (0, 0, 0), 0.7), accent)),
        "paper": hexed(paper), "ink": hexed(ink), "soft": hexed(readable(mix(ink, paper, 0.32), paper)),
        "line": hexed(mix(paper, main, 0.18)), "tint": hexed(mix(paper, main, 0.09)),
    }


# ---------- page ----------

def data_uri(path, base):
    path = os.path.normpath(os.path.join(base, path))
    kind = mimetypes.guess_type(path)[0] or ""
    if not kind.startswith("image/"):
        raise ValueError(f"{path} is not a picture")
    with open(path, "rb") as handle:
        return f"data:{kind};base64," + base64.b64encode(handle.read()).decode()


def e(value):
    safe = html.escape(text_of(value) if isinstance(value, str) else str(value), quote=True)
    return NEED.sub(lambda m: f'<mark>{m.group(1).strip()}</mark>', safe)


def span(value):
    return f"<span>{e(value)}</span>" if text_of(value) else ""


def lines(value):
    return "".join(f"<p>{e(part)}</p>" for part in re.split(r"\n\s*\n|\n", text_of(value)) if part.strip())


def money(value, currency):
    sign = {"EUR": "€", "USD": "$", "GBP": "£"}.get(currency, currency + " ")
    return sign + (f"{value:,.0f}" if float(value).is_integer() else f"{value:,.2f}")


class Page:
    def __init__(self, pitch, base, own):
        self.p, self.base, self.own, self.marks = pitch, base, own, []
        self.say = {**LABELS, **{k: v for k, v in (pitch.get("labels") or {}).items() if k in LABELS and text_of(v)}}

    def mark(self, source):
        if not self.own or not text_of(source):
            return ""
        self.marks.append(source)
        n = len(self.marks)
        return f'<details class="src"><summary aria-label="Where fact {n} came from">{n}</summary><span>{e(source)}</span></details>'

    def picture(self, item):
        path = text_of(item.get("photo"))
        if not path:
            return ""
        return f'<img src="{data_uri(path, self.base)}" alt="{e(item.get("photo_alt", ""))}">'

    def frame(self, post):
        kind, photo = post["kind"], self.picture(post)
        shots = post.get("shots") or []
        picture = text_of(post.get("picture")) or (text_of(shots[0].get("show")) if shots else "")
        length = len(text_of(post["opening"]))
        size = "" if photo else " bare" + (" long" if length > 38 else "")
        note = f'<em>{e(self.say["shot" if kind == "video" else "picture"])}: {e(picture)}</em>' if picture and not photo and kind != "carousel" else ""
        cover = (f'<div class="slide cover{" has-photo" if photo else size}">{photo}'
                 f'<strong>{e(post["opening"])}</strong>{note}</div>')
        if kind == "carousel":
            slides = post["slides"]
            rest = "".join(
                f'<div class="slide{" last" if i == len(slides) - 1 else ""}"><b>{e(s["title"])}</b>'
                f'{span(s.get("body"))}</div>'
                for i, s in enumerate(slides))
            body = f'<div class="slides" tabindex="0" role="group" aria-label="Carousel, swipe to read">{cover}{rest}</div>'
            foot = e(self.say["swipe"].replace("{n}", str(len(slides) + 1)))
        else:
            body = f'<div class="slides one">{cover}</div>'
            foot = e(self.say["video"].replace("{length}", post.get("length", "20 seconds")) if kind == "video" else self.say["photo"])
        return (f'<figure class="post {kind}"><div class="who"><i>{e(self.p["client"]["name"][:1])}</i>'
                f'{e(self.p["client"]["name"])}</div>{body}<figcaption>{foot}</figcaption></figure>')

    def post(self, post, index):
        shots = ""
        if post.get("shots"):
            rows = "".join(f'<li><b>{e(s.get("show", ""))}</b>{span(s.get("say"))}</li>' for s in post["shots"])
            shots = f'<details class="shots"><summary>{e(self.say["film"])}</summary><ol>{rows}</ol></details>'
        for other in post.get("translations") or []:
            shots += (f'<details class="shots"><summary>{e(other["language"])}</summary><div class="caption"><p><b>{e(other["opening"])}</b></p>'
                      f'{lines(other["caption"])}</div></details>')
        return (f'<article>{self.frame(post)}<div class="about"><h3>{e(post.get("day") or f"Post {index}")}</h3>'
                f'<div class="why">{e(post["why"])}{self.mark(post["source"])}</div>'
                f'<div class="caption">{lines(post["caption"])}</div>{shots}</div></article>')

    def items(self, values):
        return "".join(f'<li>{e(v["text"] if isinstance(v, dict) else v)}{self.mark(v.get("source")) if isinstance(v, dict) else ""}</li>' for v in values or [])

    def render(self, version, notes):
        p, a, c, price, plan = self.p, self.p["agency"], self.p["client"], self.p["price"], self.p.get("plan") or {}
        cur, say = price.get("currency", "EUR"), self.say
        fonts = {"serif": ("fraunces.woff2", 620, "-.02em"), "sans": ("schibsted-grotesk.woff2", 780, "-.035em")}
        face, weight, track = fonts.get(c.get("lettering"), fonts["sans"])

        def font(name):
            with open(os.path.join(ASSETS, name), "rb") as handle:
                return base64.b64encode(handle.read()).decode()
        faces = f'@font-face{{font-family:Body;src:url(data:font/woff2;base64,{font("schibsted-grotesk.woff2")}) format("woff2");font-weight:400 900}}'
        if face != "schibsted-grotesk.woff2":
            faces += f'@font-face{{font-family:Head;src:url(data:font/woff2;base64,{font(face)}) format("woff2");font-weight:100 900}}'
        colours = "".join(f"--{k}:{v};" for k, v in palette(c).items())
        logo = f'<img src="{data_uri(a["logo"], self.base)}" alt="{e(a["name"])}">' if text_of(a.get("logo")) else e(a["name"])
        tag = '<p class="tag">Made-up businesses, to show how a pitch looks</p>' if p.get("made_up") else ""
        own = ""
        if self.own:
            stop, look = notes
            listed = "".join(f"<li class=stop>{e(x)}</li>" for x in stop) + "".join(f"<li>{e(x)}</li>" for x in look)
            own = (f'<aside class="own"><b>Your check copy. Keep this one to yourself.</b> Tap a number to see where that fact came from.'
                   f'{f"<ul>{listed}</ul>" if listed else ""}</aside>')
        letter = "".join(f'<div class="par">{e(x["text"])}{self.mark(x["source"])}</div>' for x in p["letter"])
        sign = f'<p class="sign">{e(a.get("contact") or a["name"])}</p>'
        wait = p.get("waiting") or {}
        waiting = (f'<aside class="waiting"><h3>{e(say["waiting"])}</h3><p class="open">{e(wait["opening"])}</p><div class="caption">{lines(wait["caption"])}</div>'
                   f'<div class="cond">{e(wait["needs"])}{self.mark(wait["source"])}</div></aside>') if wait else ""
        posts = "".join(self.post(x, i) for i, x in enumerate(p["posts"], 1))
        hero = "".join(self.frame(x) for x in p["posts"])
        series = plan.get("series") or {}
        series_html = ""
        if text_of(series.get("name")):
            nexts = "".join(f"<li>{e(x)}</li>" for x in series.get("next") or [])
            series_html = f'<div class="series"><h3>{e(series["name"])}</h3><p>{e(series.get("idea", ""))}</p><ol>{nexts}</ol></div>'
        weeks = "".join(f'<li><h3>{e(w["when"])}</h3><ul>{self.items(w["posts"])}</ul></li>' for w in plan["calendar"])
        goal = f'<p class="goal">{e(plan["goal"])}</p>' if text_of(plan.get("goal")) else ""
        month = f'<section class="month"><h2>{e(say["month"])}</h2>{goal}<div class="cols"><ol class="weeks">{weeks}</ol>{series_html}</div></section>'
        replies = [x for x in p["asked"] if text_of(x.get("reply"))]
        asked = "".join(f'<li><h3>{e(x["ask"])}{self.mark(x["source"])}</h3><p>{e(x["reply"])}</p></li>' for x in replies)
        asked = f'<section class="asked"><h2>{e(say["asked"])}</h2><ul>{asked}</ul></section>' if replies else ""
        needs = f'<div><h3>{e(say["needs"])}</h3><ul>{self.items(p["needs"])}</ul></div>' if p.get("needs") else ""
        steps = "".join(f"<li>{e(x)}</li>" for x in p["next_steps"])
        extras = "".join(f'<li><span>{e(x["name"])}</span><b>{money(x["price"], cur)}</b></li>' for x in price.get("extras") or [])
        start = price.get("start") or {}
        start_html = f'<p class="start"><b>{e(say["small"])}</b> {e(start["text"])}</p>' if text_of(start.get("text")) else ""
        measure = ""
        if p.get("measure"):
            measure = (f'<section class="count"><h2>{e(say["count"])}</h2><ul>{self.items(p["measure"])}</ul>'
                       f'<p>{e(p.get("measure_note") or say["honest"])}</p></section>')

        def mail(subject, body):
            phone = re.sub(r"[^+\d]", "", text_of(a.get("text_to")))
            if phone:
                return f'sms:{phone}?&amp;body={quote(body)}'
            return f'mailto:{quote(a["email"], safe="@")}?subject={quote(subject)}&amp;body={quote(body)}'
        yes = mail(f'Yes, let\'s start ({c["name"]}, version {version})', f'Hi {a.get("contact") or a["name"]},\n\nYes, let\'s start with the pitch you sent (version {version}).\n\n')
        ask = mail(f'A question about your pitch ({c["name"]})', f'Hi {a.get("contact") or a["name"]},\n\n')
        until = f' {e(say["until"])} {e(p["valid_until"])}.' if text_of(p.get("valid_until")) else ""
        ai = f'<p>{e(p["ai_line"])}</p>' if text_of(p.get("ai_line")) else ""
        title = f'{"Check copy: " if self.own else ""}{p["title"]}'
        return f"""<!doctype html>
<html lang="{e(p.get("language", "en"))}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>{e(title)} | {e(a["name"])}</title>
<style>{faces}:root{{{colours}--head:{"Head" if face != "schibsted-grotesk.woff2" else "Body"},Georgia,sans-serif;--hw:{weight};--ht:{track}}}{CSS}</style></head>
<body>{own}<header><div class="bar"><span class="logo">{logo}</span><span>{e(say["for"])} {e(c["name"])}{f', {e(p["date"])}' if text_of(p.get("date")) else ""}</span></div>
{tag}<h1>{e(p["title"])}</h1><p class="lead">{e(p.get("lead", ""))}</p><div class="fan" aria-hidden="true">{hero}</div></header>
<main><section class="letter">{letter}{sign}</section>
<section class="week"><h2>{e(say["week"])}</h2>{posts}{waiting}</section>{month}{asked}
<section class="price"><div><h2>{e(say["price"])}</h2><div class="sum"><b>{money(price.get("amount", price.get("monthly")), cur)}</b> {e(price.get("per") or say["per"])}{self.mark(price["source"])}</div><p>{e(price.get("terms", ""))}{until}</p>{start_html}</div>
<div><h3>{e(say["get"])}</h3><ul class="get">{self.items(price["includes"])}</ul>{f'<h3>{e(say["extras"])}</h3><ul class="extras">{extras}</ul>' if extras else ""}</div></section>
{measure}
<section class="end"><h2>{e(p.get("closing", "Shall we start?"))}</h2><div class="after"><div><h3>{e(say["next"])}</h3><ol>{steps}</ol></div>{needs}</div><div class="go"><a class="yes" href="{yes}">{e(say["yes"])}</a><a href="{ask}">{e(say["ask"])}</a></div></section></main>
<footer><p>{e(say["drafts"].replace("{client}", c["name"]).replace("{agency}", a["name"]))}</p>{ai}</footer></body></html>"""


CSS = """
*{box-sizing:border-box;min-width:0}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.55 Body,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3,p,ul,ol,figure{margin:0}ul,ol{padding:0;list-style:none}img{display:block;max-width:100%}
h1,h2{font-family:var(--head);font-weight:var(--hw);letter-spacing:var(--ht);line-height:1.02;text-wrap:balance}
h1{font-size:clamp(42px,8.4vw,104px);max-width:11ch}h2{font-size:clamp(32px,4.6vw,56px)}h3{font-size:19px;line-height:1.25;font-weight:750;letter-spacing:-.01em}
a{color:inherit}:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
header,main>section,footer{padding-inline:max(20px,calc((100vw - 1160px)/2))}
header{background:var(--main);color:var(--on-main);padding-block:22px 0;position:relative}
.bar{display:flex;justify-content:space-between;gap:20px;font-weight:600;font-size:15px;margin-bottom:clamp(44px,7vw,92px)}.logo img{height:30px;width:auto}
.tag{display:inline-block;background:var(--accent);color:var(--on-accent);font-weight:700;font-size:14px;padding:6px 12px;border-radius:99px;margin-bottom:20px}
.lead{font-size:clamp(18px,2vw,22px);line-height:1.45;max-width:34ch;margin-top:22px}
.fan{display:flex;align-items:flex-start;gap:clamp(12px,2vw,26px);margin-top:clamp(36px,5vw,64px);height:clamp(230px,27vw,350px);overflow:hidden}
.fan .post{flex:0 0 auto;width:clamp(190px,24vw,290px)}.fan .post:nth-child(2){margin-top:34px}.fan .post:nth-child(3){margin-top:12px}
@media(min-width:1000px){.fan{position:absolute;right:max(20px,calc((100vw - 1160px)/2));top:110px;bottom:0;margin:0;height:auto;width:min(46vw,560px)}.fan .post{width:260px}.fan .post:nth-child(3){display:none}header{min-height:600px;padding-bottom:70px}h1{font-size:clamp(56px,6.2vw,88px);max-width:min(560px,43vw)}}
main>section{padding-block:clamp(56px,8vw,112px)}
.letter .par{font-size:clamp(20px,2vw,25px);line-height:1.45;letter-spacing:-.01em;max-width:33em;text-wrap:pretty}.letter .par+.par{margin-top:.9em}.sign{font:var(--hw) 27px/1.2 var(--head);letter-spacing:var(--ht);margin-top:30px}
.waiting{margin-top:clamp(56px,8vw,104px);background:var(--paper);border-radius:22px;padding:clamp(24px,3.4vw,44px);max-width:760px}.waiting h3{font-size:15px;color:var(--soft)}.waiting .open{font:var(--hw) clamp(27px,3vw,38px)/1.08 var(--head);letter-spacing:var(--ht);margin:8px 0 18px}.waiting .cond{margin-top:20px;font-weight:600}
@media(min-width:860px){.price,.count{display:grid;grid-template-columns:1fr 1.15fr;gap:60px}}
.week{background:var(--tint)}.week h2{margin-bottom:clamp(32px,5vw,64px)}
article{display:grid;gap:26px}article+article{margin-top:clamp(56px,8vw,104px)}
@media(min-width:760px){article{grid-template-columns:340px 1fr;gap:clamp(32px,6vw,84px);align-items:center}article:nth-of-type(even){grid-template-columns:1fr 340px}article:nth-of-type(even) .post{order:2}}
.post{background:#fff;color:#16181a;border-radius:20px;overflow:hidden;box-shadow:0 1px 1px #0001,0 18px 40px -18px #0005;width:100%;max-width:340px}
.who{display:flex;align-items:center;gap:9px;padding:11px 13px;font-size:14px;font-weight:700}.who i{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--main);color:var(--on-main);font-style:normal;font-size:13px}
.slides{container-type:inline-size;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:thin;scrollbar-color:var(--main) transparent}.carousel .slide{flex-basis:90%}.carousel .cover strong{font-size:9.6cqi!important}
.slide{flex:0 0 100%;aspect-ratio:4/5;scroll-snap-align:start;padding:7.5cqi;display:flex;flex-direction:column;justify-content:flex-end;gap:10px;background:var(--paper);color:var(--ink);position:relative}
.video .slide{aspect-ratio:9/14}
.slide b{font:var(--hw) 27px/1.1 var(--head);letter-spacing:var(--ht);text-wrap:balance}.slide span{font-size:16px;line-height:1.42}
.slide.cover{background:var(--accent);color:var(--on-accent);justify-content:flex-start}.slide.cover strong{font:var(--hw) 10.9cqi/1.02 var(--head);letter-spacing:var(--ht);text-wrap:balance;position:relative}
.video .cover{background:var(--main);color:var(--on-main)}.slide.last{background:var(--main);color:var(--on-main)}
.slide.cover.bare{justify-content:space-between}.slide.cover.bare strong{font-size:17.5cqi!important;line-height:.97;text-wrap:pretty}.carousel .slide.cover.bare strong{font-size:14.6cqi!important}.slide.cover.bare.long strong{font-size:14cqi!important}.carousel .slide.cover.bare.long strong{font-size:12cqi!important}.cover em{font-style:normal;font-size:max(12px,4.6cqi);line-height:1.35;font-weight:600;border-top:1px solid color-mix(in srgb,currentColor 35%,transparent);padding-top:3.5cqi}.fan .cover em{display:none}
.cover.has-photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
figcaption{font-size:13px;font-weight:600;padding:10px 14px 12px;color:#55595d}.fan figcaption{display:none}.fan .slides{overflow:hidden}.fan .cover strong{font-size:10.8cqi!important}.fan .slide{flex-basis:100%!important}
.about h3{font-size:15px;color:var(--soft)}.why{font-size:clamp(20px,2.1vw,25px);line-height:1.32;letter-spacing:-.012em;font-weight:600;margin:8px 0 20px;max-width:30em;text-wrap:pretty}
.caption{border-left:2px solid var(--line);padding-left:18px;display:grid;gap:9px;max-width:34em}
.shots{margin-top:20px}.shots summary{cursor:pointer;font-weight:700;min-height:44px;display:inline-flex;align-items:center;text-decoration:underline;text-underline-offset:4px}.shots ol{counter-reset:s;display:grid;gap:12px;margin-top:8px;max-width:34em}.shots li{counter-increment:s;padding-left:34px;position:relative}.shots li:before{content:counter(s);position:absolute;left:0;top:0;font-weight:800;color:var(--soft)}.shots li b{display:block;font-weight:650}.shots li span{color:var(--soft)}
.cols{display:grid;gap:36px 72px;margin-top:clamp(28px,4vw,48px)}@media(min-width:860px){.cols{grid-template-columns:1fr 1fr}}
mark{background:none;color:inherit;border:1.5px dashed currentColor;border-radius:8px;padding:0 .3em;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.asked ul{margin-top:clamp(24px,3vw,40px);display:grid;gap:0 60px}.asked li{border-top:1px solid var(--line);padding-block:20px}.asked li h3{margin-bottom:6px;font-size:21px}.asked li p{max-width:38em}@media(min-width:860px){.asked ul{grid-template-columns:1fr 1fr}}
.goal{font-size:clamp(20px,2.1vw,25px);line-height:1.35;max-width:30em;margin-top:18px}.weeks>li{border-top:1px solid var(--line);padding-block:16px;display:grid;grid-template-columns:minmax(88px,130px) 1fr;gap:16px}.weeks li li+li{margin-top:7px}
.after{margin-top:32px;display:grid;gap:28px 72px}@media(min-width:760px){.after{grid-template-columns:1fr 1fr}}.after ul{margin-top:10px}.after ul li{border-top:1px solid var(--line);padding:9px 0}.after ol{list-style:decimal;padding-left:22px;margin-top:10px}.after li{padding:5px 0 5px 4px}
.series{align-self:start;background:var(--accent);color:var(--on-accent);border-radius:22px;padding:30px}.series h3{font:var(--hw) 31px/1.06 var(--head);letter-spacing:var(--ht);margin-bottom:10px}.series ol{margin-top:20px;display:grid;gap:9px;font-weight:650}
.price{background:var(--main);color:var(--on-main)}.sum{margin:26px 0 14px;font-size:20px}.sum b{display:block;font:var(--hw) clamp(60px,9vw,112px)/1 var(--head);letter-spacing:var(--ht)}
.start{margin-top:24px;padding-top:20px;border-top:1px solid color-mix(in srgb,currentColor 28%,transparent)}.price h3{margin-bottom:8px}.price h3+ul+h3{margin-top:34px}@media(max-width:859px){.price>div+div{margin-top:44px}}
.get li,.extras li{padding-block:12px;border-top:1px solid color-mix(in srgb,currentColor 25%,transparent)}.extras li{display:flex;justify-content:space-between;gap:20px}
.count li{padding-block:12px;border-top:1px solid var(--line)}.count{background:var(--tint)}.count p{color:var(--soft);max-width:36em;margin-top:22px}@media(min-width:860px){.count p{grid-column:2;margin-top:-30px}}
.end{text-align:left}.end h2{font-size:clamp(40px,7vw,84px);max-width:13ch}.go{display:flex;flex-wrap:wrap;gap:14px 26px;align-items:center;margin-top:34px;font-weight:700}.go a{min-height:48px;display:inline-flex;align-items:center;text-underline-offset:5px}.go .yes{background:var(--main);color:var(--on-main);text-decoration:none;padding:16px 30px;border-radius:99px;font-size:19px}
footer{padding-block:26px 44px;font-size:14px;color:var(--soft);border-top:1px solid var(--line)}
.own{background:#fff4c7;color:#2b2300;padding:16px max(20px,calc((100vw - 1160px)/2));font-size:15px}.own ul{margin-top:8px;list-style:disc;padding-left:20px}.own .stop{font-weight:700;color:#8c1d00}
.src{display:inline-block;position:relative;vertical-align:super;line-height:1}.src summary{list-style:none;cursor:pointer;background:#ffe27a;color:#2b2300;font:700 12px/1 Body,sans-serif;min-width:24px;padding:6px 7px;border-radius:99px;text-align:center;margin-left:7px;letter-spacing:0}.src summary::-webkit-details-marker{display:none}
.src span{position:absolute;z-index:5;left:0;top:28px;width:max-content;max-width:min(270px,62vw);background:#2b2300;color:#fff;font:500 14px/1.4 Body,sans-serif;letter-spacing:0;padding:11px 13px;border-radius:10px}
@media print{.shots:not([open])>*{display:block}.fan{display:none}header{min-height:0!important;padding-bottom:30px}article,.series{break-inside:avoid}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
"""


def slug(value):
    value = value.lower().translate(str.maketrans({"æ": "ae", "ø": "o", "ß": "ss", "ł": "l", "đ": "d", "œ": "oe"}))
    value = "".join(c for c in unicodedata.normalize("NFKD", value) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-") or "client"


def main(argv):
    if len(argv) != 3:
        print("Use: python3 pitch_page.py pitch.json output-folder", file=sys.stderr)
        return 2
    try:
        with open(argv[1], encoding="utf-8") as handle:
            pitch = json.load(handle)
    except (OSError, ValueError) as error:
        print(f"Can't read {argv[1]}: {error}", file=sys.stderr)
        return 2
    stop, look = check(pitch)
    for item in stop:
        print(f"FIX   {item}")
    for item in look:
        print(f"LOOK  {item}")
    if stop:
        print(f"\nNo page written. {len(stop)} thing{'s' if len(stop) != 1 else ''} to fix first.")
        return 1
    version = hashlib.sha256(json.dumps(pitch, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:6]
    base = os.path.dirname(os.path.abspath(argv[1]))
    os.makedirs(argv[2], exist_ok=True)
    try:
        pages = [(name, Page(pitch, base, own).render(version, (stop, look))) for name, own in (("pitch", False), ("check", True))]
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"No page written. Something in the pitch file is missing or unreadable: {error}", file=sys.stderr)
        return 1
    for name, page in pages:
        path = os.path.join(argv[2], f"{slug(pitch['client']['name'])}-{name}.html")
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(page)
        print(f"WROTE {path}")
    print(f"Version {version}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
