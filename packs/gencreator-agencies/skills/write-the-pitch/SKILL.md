---
name: write-the-pitch
description: Turns call notes into a pitch page a client can open on a phone: what they said, three finished posts for their first week, an answer to everything they asked for, the first month and the agency price. Use when a social media agency says "write the pitch", "write a proposal", "social media proposal", "they want a quote", "send them something", or pastes notes or a transcript from a client call. Works out the price from hours, cost and margin.
license: MIT
metadata:
  version: "0.1.0"
---

# Write the pitch

The client opens one page and sees their own business in it. That's the whole idea.

## Ask for

Use what's already in the conversation. Then ask for what's missing, in one message:

1. **Call notes or a transcript.** Tell them to leave out anything private. No call yet? Run prep-the-call first. Sample posts are for people who've talked to the agency.
2. **The client's website.**
3. **What they've tried, what they can spend, who decides.** "Don't know yet" is a fine answer and becomes a question to ask.
4. **Hours and cost** for a normal month, or the price they've already decided on.
5. **Agency name, email, the client's two main colours.** A photo for each post if they have one.

## Do

### 1. Listen first

List every one of these from the notes, however small:

- what they asked for ("open with the dress story", "put the price on it", "in German too")
- what they wished for, including things nobody can promise
- what they refused, and what worried them
- a favour, a joke or an offer they made
- two things that don't match, such as 48 hours on the website and five days on the call
- how they talk. Copy down five of their own phrases.

Each one goes into `asked`. Most are answered by the pitch itself, so write `where`, and only the owner sees it. Write a `reply` for the client only when they'd otherwise wonder: a no, a change, or something the page doesn't show. Usually two to four replies, one or two sentences each. Say no kindly, give the reason and offer something in its place. If you drop a request and only tell the agency, the client thinks nobody listened.

Private matters, such as a sick relative, partners who disagree or your margin, stay in `open_questions`.

### 2. Write three finished posts

Read `references/posts-people-watch.md` first.

- **Finished means they could go out on Monday.** Write them with what you know. Missing a price or a date? Write a good post that doesn't need it, and ask for the detail in `needs`. One `{need: winter service price}` in all three posts together is allowed, and only when the client asked for exactly that detail. The page shows it as a dashed box.
- **The post they asked for is one of the three**, unless it needs somebody else's yes.
- **A story about a customer, a student or a child needs that person's yes.** Never build the first week on it. Write it in full in `waiting`, leave out names and anything that gives the person away, and say whose yes it needs. The client sees you listened, and nothing stalls.
- **Aim one post at the customers they want more of.**
- **Sound like them.** Use their phrases and their kind of humour. If they're dry, be dry. A calm law firm doesn't do quizzes.
- Don't hand their website back to them, and don't explain the joke.
- Every fact comes from the notes or the website. That includes how many, how often and "only we do this".

### 3. Plan the first month

Week by week in `plan.calendar`, with a goal in one line. Name each post by its subject, the way you'd tell a friend. "Locals' post" and "carousel" aren't subjects. If they talked about a season or a deadline, show how you get there, even if it's three months away.

Offer as many posts as the hours honestly allow. One filming visit feeds several posts, and a photo with three good lines takes minutes. Then check: hours divided by posts, travel included. Fit it to their season and to what can be filmed then. Add one series they can keep up.

If the job isn't monthly, plan the period they asked for and set `price.per`, such as "for the whole season".

### 4. Work out the price

Never guess it.
`python3 ${CLAUDE_SKILL_DIR}/scripts/price.py '{"currency":"EUR","hourly_cost":38,"margin":50,"costs":60,"hours":{"planning":3,"filming":4,"editing":12,"comments":3,"calls":2}}'`
It uses cost divided by (1 minus margin). Hours and costs can cover a month or a whole project.

- Budget below the price: fewer posts at the same margin before a discount.
- Budget above it: offer the work that fits the budget at the same margin, and tell the owner.
- Say what they'll pay with tax. Use the rate in the notes, or the country's standard rate, and ask the owner to check it. If the client named a limit, compare it with the total including tax. Never write "we'll tell you the total later".
- Hours, cost and margin never appear in anything the client reads.

One recommended package. Extras only if you know their price. Offer a smaller paid start with an end date if they were burned before.

### 5. Write the letter

It's the first thing they read, and it decides whether they read on. Two to four short paragraphs, 60 to 130 words, the way you'd talk to them across the table:

- start with the thing they said that stuck with you
- say what the first month is for, in their terms
- if they want something nobody can promise, say so here, kindly, with their own numbers

No headings, no list of what's on the page, no compliments about their business. Write "I" if the agency is one person.

Then `next_steps`: three to five, from their yes to the first post, with days where you know them. Keep `needs` to three small things they can answer in one message. Every job you hand them is a reason not to reply. If they said "text me", set `agency.text_to` and write a text.

### 6. Build it

Read `references/words.md` and check every line. Then write `pitch.json` using `references/pitch-file.md` and run
`python3 ${CLAUDE_SKILL_DIR}/scripts/pitch_page.py pitch.json out`
It refuses to build when a request has no answer, a fact has no source, the price is missing or something promises a result. Fix the cause. Don't reword a promise to get past the check.

### 7. Read it as the client

On a phone, between two customers.

- Does it sound like a person wrote it to them? Read the letter out loud.
- Does anything appear twice? Keep the better one.
- Would they laugh, nod or send a post to someone? Rewrite the weakest of the three.
- Cut whatever they'd skim. Aim for 850 words or fewer.

## Give back

1. **The check copy** (`...-check.html`): the same page with a number beside each fact that shows where it came from. Ask the owner to read this one.
2. **The client page** (`...-pitch.html`): a single file that loads nothing from elsewhere. They can send the file, print it to PDF, or share it as a page from their own Claude account if their plan allows that.
3. A list of what to ask the client, and what you weren't sure about.
4. A short email or text to send with it, whichever they use. Under 60 words.

If scripts can't run here, write the same pitch as a page or document in the same order, keep the source list for the owner, and do the price sum by hand and show it.

You never send it. Whoever wins the work, the agency's own contract still applies.
