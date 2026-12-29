---
name: rtl-interface-craft
description: "Build or review Arabic, Hebrew, Persian or Urdu interfaces so direction, icons, mixed text, numerals and type all work right to left. Use when a page sets dir=rtl, when localising a left-to-right design, or when RTL text shows misplaced punctuation, signs or broken letters."
license: CC-BY-4.0
---

# RTL interface craft

Most broken RTL screens are a left-to-right layout with translated words inside. Fix direction first and style second.

## Direction

1. Set `dir="rtl"` and the correct `lang` on the root.
2. Replace physical sides with logical ones: `margin-inline-start`, `inset-inline-end`, `text-align: start`. In Tailwind use `ms-*`, `pe-*`, `start-*`, `text-start`, `rounded-s-*`. Search the diff for `ml-`, `mr-`, `left-`, `right-` and `text-left`; each hit needs a reason to stay.
3. Sidebars, logo position, steppers, sliders and progress fills all start from the right.
4. Never mirror a container with `scaleX(-1)`. It mirrors the letters too.

## Icons

| Mirror | Leave alone |
|---|---|
| Back, forward, breadcrumb chevrons, undo, redo, reply, send, list indent | Media controls, clock, checkmark, search, phone, logos, anything containing Latin letters |

## Mixed-direction text

- Wrap Latin names, code, versions and links in `<bdi>`, or punctuation moves to the wrong end.
- Wrap signed values in `<bdi dir="ltr">`, or `+12%` renders as `12%+`.
- Wrap user-supplied text in `<bdi>`. Put `dir="auto"` only on inline elements, since on a table cell it flips the column alignment.
- Email, URL, phone and code inputs stay `dir="ltr"` with `text-align: end`.

## Numerals

Use one digit system per screen, chosen for the audience, and produce it with `Intl.NumberFormat`. Hebrew uses Western digits. Persian has its own digit forms, separate from Arabic-Indic.

## Type

| | Arabic script | Hebrew |
|---|---|---|
| Letter spacing | Always 0; tracking breaks joined letters | 0 on interface text |
| Body size | 15 to 17 px, captions 13 px or more | Follow the paired Latin family |
| Body line height | 1.6 to 1.8 | 1.5 to 1.6; 1.7 to 1.9 with vowel points |
| Heading line height | 1.3 to 1.4 | 1.15 to 1.25 |
| Emphasis | Weight or colour, never a synthetic italic or capitals | The same |

Choose a family drawn for the script with real weights and pair it with a matching Latin. A Latin font that falls back to the system Arabic face is a defect, not a choice.

## Copy

Arabic uses `،` `؛` `؟` with no space before and one after. A Hebrew prefix joins a Latin word or number with a hyphen, as in `ב-2026`. Copy with source-language word order needs a native rewrite. An agent can check mechanics; a native reader approves the words.

## Pass criteria

- [ ] No unexplained physical-side utility in the changed files
- [ ] Screenshots at 375 px and 1440 px in both directions, compared side by side
- [ ] A test string with a Latin name, a version number, `+12%` and a trailing question mark renders in order
- [ ] A native reader has signed off, or the handoff says nobody has

## Provenance

Adapted from `heydamir/unslop`, `skills/unslop/references/rtl.md`, at `86c7e48a902b3ebab404a79489efdf16ae068773`, by its authors, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: condensed, reordered into checks, and its font shortlist and most copy rules left out. The pass criteria and the native-reader rule are ours. This file keeps CC BY 4.0, so keep this credit when you copy it.

Built on SIP.
