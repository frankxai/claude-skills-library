# GenCreator for Agencies

For social media agencies of two to ten people. It turns the notes from a good call into a pitch the client can open on a phone: a short letter, their own first week as three finished posts, the first month and your price. Then it helps you start the client, write the week and send a report they'll read.

You stay in charge of every message. Nothing is sent, scheduled or published for you.

## Add it

**In the Claude app:** [open this link](https://claude.ai/customize/plugins/new?marketplace=frankxai%2Fclaude-skills-library&plugin=gencreator-agencies), check what it contains and add it.

If the link doesn't open the plugin, go to Plugins, choose Add, then Add marketplace, enter `frankxai/claude-skills-library` and pick GenCreator for Agencies. On a Team or Enterprise plan the person who manages Claude may have to do this.

**In Claude Code:** `claude plugin install gencreator-agencies --marketplace frankxai/claude-skills-library`

## Eight jobs, in the order you work

| Say this | You give it | You get |
|---|---|---|
| Message people I know | Past clients, contacts, lost pitches | Five names with a reason to write, and a draft for each |
| Prep the call | Their website and screenshots of their posts | Three things worth fixing, where you saw each, and what to ask |
| Write the pitch | Your call notes, your hours and costs | A pitch page with three finished posts and your price, plus a check copy that shows where every fact came from and where each of their requests is answered |
| Answer a cheaper quote | What they said, and your quote | A reply, a fair side by side and a smaller package at the same margin |
| Follow up | The pitch and what's been said since | One message with something new in it |
| Start the client | The pitch they said yes to | What to ask for, a scope sheet and notes every later job reads |
| Write the week | A recording, notes or photos | The posts, a filming list and an approval list |
| Month-end report | The numbers and what the client told you | One page for the client, and private notes for you |

See a finished pitch: `examples/pitch.json` and the call notes it came from, `examples/call-notes.md`. Both businesses are made up.

## What it won't do

- Promise followers, reach, leads or sales. The page builder stops when it finds a promise like that.
- Guess a price. You give the hours and costs, or the price itself.
- Read an Instagram or TikTok account from a handle. Send screenshots or an export.
- Write unasked-for work for strangers, or bulk cold messages.
- Replace your contract or legal advice.

## Tools it can use

Four connections come with it. All are optional and you sign in to each one yourself: **Google Drive** for client files, **Firecrawl** for reading a website, **Canva** for slides in your own template and **Metricool** for numbers and drafts. Each has its own terms and prices. Any other tool connected to your Claude works too. Nobody pays to be on this list.

## Your data

The plugin has no server of its own and sends nothing to GenCreator. Your notes stay in your Claude account and in the tools you connect. The pitch page is a single file that loads nothing from other websites. Leave private details out of call notes, and ask before you use a client's numbers as proof.

## Fonts

Schibsted Grotesk and Fraunces are built into the page under the SIL Open Font License. See `skills/write-the-pitch/assets/FONT-LICENSES.txt`.
