---
name: editorial-reference-research
description: "Builds a primary-source editorial and educational reference library before authoring courses, documentation, or community posts. Use when grounding voice calibration, curriculum design, or community formats in verified external examples rather than LLM defaults."
license: MIT
metadata:
  family: editorial-intelligence
  version: "2.0.0"
  updated: "2026-12-14"
  author: "FrankX / Starlight Intelligence"
---

# Editorial Reference Research

Study real, primary examples before drafting brand guidelines, syllabi, or community copy. Extract concrete editorial and instructional mechanisms without imitating another organization's trademark tone, slogans, or fictional lore.

## Activation Conditions
- Starting or overhauling a publication, academy curriculum, documentation hub, or member onboarding flow.
- Diagnosing why existing copy feels generic, bloated, disconnected from practitioner work, or reliant on synthetic buzzwords.

## Context Requirements
1. Target audience profiles, reading contexts, and practitioner goals.
2. Current date (`YYYY-MM-DD`) for explicit retrieval timestamps.
3. Access to primary external URLs via web search or browser inspection (never summarize unvisited pages from memory).
4. Explicit non-copy boundary rules for trademark metaphors and house styles.

## Decision Rules
1. **Primary sources only:** Reject secondary recaps, benchmark roundups, or unverified quotes. Every entry must cite an exact inspected URL and retrieval date.
2. **Mechanism over adjectives:** Never summarize an example as "inspiring" or "clean." Name the observable structure (dated living-update banners, scoped runtime labels, top-down runnable examples, explicit caveat headings).
3. **Separate transferable principles from house trademarks:** Record both what transfers across formats and what belongs solely to the source organization.
4. **Match format to reader job:** Separate lab engineering essays, short interactive labs, and creator craft interviews so community spaces never copy enterprise release-note stiffness.

## Output Contract
Produce a versioned markdown document (`REFERENCE_LIBRARY_<date>.md`) with:
- Semantic version and date header.
- Benchmark entries across AI labs, technical education programs, product documentation, founder essays, and active communities.
- Six fixed fields per entry: Exact URL and Retrieval Date, Audience and Purpose, Principles Demonstrated, Why It Works, What Transfers, What Not to Copy.
- A distilled numbered list of testable editorial rules for downstream voice and review skills.

## Worked Examples
**Accepted entry fragment:**
- *Source:* `https://www.anthropic.com/research/building-effective-agents` (retrieved 2026-12-14).
- *Mechanism:* Opens with a dated living-update notice linking to newer harness guidance instead of silently leaving stale advice live; defines *workflow* vs *agent* by control flow rather than hype.
- *Transferable rule:* Date version-sensitive guidance explicitly and separate control-flow definitions from marketing claims.
- *Do not copy:* Detached lab-report formality inside peer feedback threads.

**Rejected entry fragment:**
- *"Leading AI labs write clear, transformative documentation that inspires engineers everywhere."* (Fails primary URL, date, mechanism, and non-copy gates.)

## Failure Modes
- Citing URLs from memory that 404 or no longer say what the claim states.
- Borrowing a benchmark's distinctive mascot, slang, or layout gimmick wholesale.
- Dumping raw link lists with no derived rules that a copy editor can apply.

## Evaluation Fixtures
1. **Fixture ERR-01 (Source Integrity):** Every cited external benchmark contains a full `https://` URL, `YYYY-MM-DD` retrieval date, and at least one explicit "What Not to Copy" item.
2. **Fixture ERR-02 (Actionability):** Derived editorial principles map to observable prose or structural checks (word budget, runtime badge, failure example) rather than vague adjectives.

---
Built on SIP
