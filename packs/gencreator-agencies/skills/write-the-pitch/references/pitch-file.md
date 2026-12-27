# The pitch file

`scripts/pitch_page.py` reads one JSON file. A complete example ships with the plugin in `examples/pitch.json`; the shape is below.

```json
{
  "language": "en", "date": "7 January", "valid_until": "31 January",
  "title": "Under eight words, about them",
  "lead": "One or two sentences: what's on this page.",
  "agency": {"name": "", "contact": "", "email": "", "text_to": "+31 6 ... if they want a text", "logo": "logo.svg"},
  "client": {"name": "", "lettering": "serif or sans", "colors": {"main": "#1f4d3a", "accent": "#f2b84b"}},
  "letter": [{"text": "One short paragraph", "source": "Call, 6 January: their words"}],
  "asked": [{"ask": "Close to their words", "where": "post 1", "source": "Call, 6 January"},
            {"ask": "Close to their words", "reply": "Why not, and what we do instead", "source": "Call, 6 January"}],
  "posts": [
    {"kind": "carousel", "day": "", "opening": "", "slides": [{"title": "", "body": "What it says, and what's in the picture"}],
     "caption": "", "why": "", "source": "", "photo": "optional.jpg", "photo_alt": ""},
    {"kind": "video", "day": "", "length": "20 seconds", "opening": "", "shots": [{"show": "", "say": ""}],
     "caption": "", "why": "", "source": ""},
    {"kind": "photo", "day": "", "opening": "", "picture": "What the photo will show", "caption": "", "why": "", "source": ""}
  ],
  "waiting": {"opening": "", "caption": "", "needs": "Whose yes it needs, and that nothing happens without it", "source": ""},
  "plan": {"goal": "What this month is for, in one line",
           "calendar": [{"when": "Week 1", "posts": ["The three posts above"]}, {"when": "Week 2", "posts": ["Tuesday, video: its subject"]}],
           "series": {"name": "", "idea": "", "next": ["", "", ""]}},
  "price": {"currency": "EUR", "amount": 1950, "per": "a month", "terms": "Excluding VAT. ...", "source": "How the price was worked out",
            "includes": [""], "extras": [{"name": "", "price": 0}], "start": {"text": "A smaller paid start, optional"}},
  "measure": ["What you'll count, with today's number where you have it"],
  "needs": ["Three small things at most"],
  "next_steps": ["You reply yes", "We film on Tuesday at 11"],
  "ai_line": "Only if the agency wants it and it's true",
  "closing": "A question that's easy to answer",
  "open_questions": ["Things the owner still has to ask"]
}
```

- `source` fields show up only in the check copy. The client never sees them. `open_questions` stay in the check copy too.
- **A gap the client has to fill** is written as `{need: winter service price}` in any line they read. It shows as a dashed box and lands on the owner's list.
- **Another language:** add `"translations": [{"language": "Deutsch", "opening": "", "caption": ""}]` to a post. Ask the owner to have it checked by someone who speaks it.
- **A page in the client's language:** set `language`, and translate the fixed headings with `labels` (`for asked waiting week month price per get extras small needs count next film until shot picture swipe video photo yes ask drafts honest`). Keep `{n}`, `{length}`, `{client}` and `{agency}` where they appear. `labels.week` can also say "Your first three posts" when they won't run in one week.
- Exactly three posts. Two to five paragraphs in `letter`, signed with `agency.contact`.
- `asked`: `where` is for the owner's check copy, `reply` is for the client. Each item needs one of them. `waiting` is optional.
- `why` is written to the client: what this post does for them.
- Colours are adjusted automatically when text would be hard to read.
- Pictures are paths next to the JSON file. They are built into the page. Use the client's own photos with permission. With no photo, the opening line fills the frame and a short note says what the camera will show: the first shot for a video, `picture` for a photo post.
- `lettering`: serif suits food, craft, hospitality and wellness. Sans suits most others.
- Set `"made_up": true` for a demonstration. The page then says so.
