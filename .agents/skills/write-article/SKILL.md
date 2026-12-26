---
name: write-article
description: Write a complete OpenIdear article from a topic, using the real Content Studio AI - ideas, brief, author input, outline, draft, edit, fact check, cover and SEO text. Use when asked to write or test-write an article, run the Content Studio flow end to end, or turn a topic into a finished post.
---

# Write an article, from topic to finished post

Talk to the owner in Vietnamese. The article's language is their choice: `vi` or `en`.

The owner decides at three points: the idea, their own input, and the final text. If they say "you choose", choose, and tell them what you chose and why.

## What an OpenIdear article is

- **Knowledge, not a diary.** It explains how something works, why, and what the reader should do. No "I", "mình" or "tôi", and no story about the author. This holds for every article.
- **Deep enough to act on.** Each section gives the explanation, a concrete example or number, and the limits or exceptions. About 1,500 words or more, unless the owner asks for a short one. Never pad to reach a length.
- **Pictures in the body.** At least two that explain something: a diagram, a chart, or a screenshot of an official page. A decorative stock photo does not count.

For a how-to or a buying guide, also follow [write-guide](../write-guide/SKILL.md): it has the structure, the step format and the review for guides.

## Before you start

- Ask for what is missing, in one message: the topic, the language, and any facts, measurements, prices or sources they have about it.
- The backend `.env` points at the **live database**. Always go through `scripts/flow.mjs`. It uses the temporary database `openidear_image_test`, turns off background jobs, email and payments, and refuses any other database. Never run `npm run dev` in the backend for this.
- Get the owner's OK before `setup` creates that database and before spending AI quota. One article is about 5 Gemini requests and cost about 0.16 USD on 2026-12-25. The free tier has 20 Helium requests a day.
- Never print `.env` values.

## Steps

Run from the frontend repo. `F` stands for `node .agents/skills/write-article/scripts/flow.mjs`. Files go to the folder that `setup` prints.

| # | Command | Then |
| :-- | :-- | :-- |
| 1 | `F setup` | Creates the temporary database and a test account |
| 2 | `F serve` | Run in the background. Wait until `F ready` succeeds |
| 3 | `F ideas "<topic>" vi` | **Stop 1:** show the ideas and recommend one |
| 4 | `F brief <idea number>` | **Stop 2:** show the angle and the `inputStarters`, and ask for their facts |
| 5 | Write the facts to `input.txt` in that folder, then `F outline` | Pick a title and an opening (rules below) |
| 6 | `F write <title number> <opening number>` | Writes `article.md`, already edited by the second AI |
| 7 | `F check` | Lists numbers and absolute claims to verify. Then do the review below |
| 8 | `F cover` | Searches with the outline's `coverQuery`. For other pictures: `F cover "<English keywords>"`. Look at the results and choose, or say that none fits |
| 9 | `F html` | Makes `article.html` for the editor's HTML mode |
| 10 | Stop the server you started, then `F clean` | Deletes the temporary database. The article files stay |

If a step fails, run that step again. Do not start over: results are saved after each step. Always finish with step 10, also after a failure.

## How to choose

**Idea.** Prefer, in this order: one with real numbers or official sources behind it; one that answers a single specific question; one that does not repeat a published article. The temporary database is empty, so the duplicate check finds nothing: search the live site for the topic yourself.

**Author input.** Write down only what the owner said, or what you measured in this session and can show. Give each number its unit and how it was measured. No input is fine; made-up input is not. The article uses these facts neutrally ("one measurement showed 104 seconds"), and one measurement is one example, not a general rule.

**Title.** It names a concrete situation or result, and the article delivers exactly that. Avoid "complete guide" and "everything about".

**Opening.** The reader's problem or a real result, in the first sentence.

## Review before showing the article

Fix these in `article.md` yourself, and tell the owner what you changed:

1. **Numbers.** Every number is in the author input, is arithmetic from it, or is checked against a source.
2. **Headings and table cells.** Each one agrees with the text below it. The AI once wrote "still downloads the 1170px image" when 1170px was the width needed and the file was 1600px.
3. **Absolute claims.** "always", "never", "luôn", "chắc chắn": check them or soften them.
4. **Names that change.** Tool labels, menu names, versions and prices: check the current official page.
5. **Personal voice.** Rewrite every first-person sentence as neutral knowledge, also when the fact comes from the author input.
6. **Code.** It runs or is valid, and does what the text says.
7. **Depth.** Expand any section that only states a point without explaining it or giving an example.
8. **Boxes and lists.** Tips, warnings and checks start with a label the editor knows (`> **Tip:**`, `> **Cảnh báo:**`), and things to prepare are `- [ ]` items. The table is in [write-guide](../write-guide/SKILL.md).
9. **Pictures.** The outline plans them in each section's `visual`. The AI draws diagrams as `mermaid` blocks. Make the charts and screenshots yourself, or tell the owner which are missing. Each one needs a caption, alt text and, if it is not ours, its source.

## Cover and SEO text

- **Cover:** the outline suggests keywords in `coverQuery`. For your own search, use 2 or 3 English words for something visible. Longer searches find almost nothing. A Vietnamese title once returned a stranger's portrait. Look at the picture itself. No portraits of private people. Keep the author and licence.
- **SEO description:** start from the outline's `seoDescription`. Check that it still fits the finished article: one or two complete sentences, at most 160 characters.

## Hand over

Give the owner, in this order: the finished article, the title, SEO description, tags and cover with its credit, what you corrected, and what they still need to check. Say where the files are. The work folder is temporary, so offer to copy them somewhere safe.

To put it on the site, the owner opens the editor, switches to HTML mode, pastes `article.html`, adds the title and cover, and publishes. **Never publish for them.**

## Known problems

- **Claude as the writer** needs a valid `ANTHROPIC_API_KEY`. With a rejected key, Gemini Helium writes the article instead, and `F write` prints which model it was. The script uses `gemini-helium`; set `FLOW_MODEL` to change it.
- **Quota:** when Helium runs out, the backend continues with Flash Lite. Tell the owner, because quality drops.
- When one of these is fixed in the app, update this file.
