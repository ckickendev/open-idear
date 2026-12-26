---
name: write-guide
description: Plan, write or review an OpenIdear how-to guide or buying guide - structure, steps, checks, warnings, checklists, troubleshooting, and the editor blocks for them. Use for "how to", "hướng dẫn", "cách làm", step-by-step or buying-advice articles, and to improve an existing guide.
---

# Write a guide the reader can finish

A guide succeeds when a first-timer reaches the result without opening another page. This skill covers the structure. [write-article](../write-article/SKILL.md) covers the house voice, the facts, the pictures and the AI writing flow; its rules apply here too.

Talk to the owner in Vietnamese. The language of the article is their choice.

## Choose the kind

| The reader asks | Kind | Editor template |
| :-- | :-- | :-- |
| "How do I do this?" | How-to guide | `/` then "How-to guide" |
| "What should I buy?" | Buying guide | `/` then "Buying guide" |
| Both | Two articles that link to each other | One each |

Do not mix them. A shopping list in the middle of the steps makes the reader lose their place.

## Before writing

Find out these things. Ask the owner only for what you cannot look up:

1. **Who** does this, and what they already know.
2. **The end state**, as something the reader can see: "the PC shows the BIOS screen", not "a working PC".
3. **What can go wrong** that hurts someone, breaks something or loses data.
4. **Facts with a source**: sizes, limits, versions and prices. Use the maker's manual or official page. Note the date for prices.

## How-to guide: the parts, in order

| Part | What it must do | Block |
| :-- | :-- | :-- |
| Opening | The reader's situation and the result, in 2-3 sentences | Text |
| At a glance | Realistic time for a first try, difficulty, cost, who should skip it | At a glance |
| What to prepare | Every tool and item, each with the reason. Optional items say when they help | Checklist |
| Before you start | What must match, plus the one or two dangers | Warning or Danger |
| Steps | See below | Step, then How to check |
| Test the result | Test everything together before the reader relies on it | Text or Checklist |
| If something goes wrong | What happens, likely cause, what to do. Most common first | Troubleshooting |
| Questions | Only what the guide has not answered | Question |

Leave out a part that has nothing real to say. Never fill it to complete the set.

### A step

> ### Step 3: Seat the memory
> Open the clips on slots 2 and 4. Line up the notch. Press both ends until each clip clicks.
>
> These two slots let the memory run in dual channel. Other slots work, but slower.
>
> *(picture: the two slots, with the notch marked)*
>
> **How to check:** both clips are closed, and the gold contacts are no longer visible. If one end sits higher, take the stick out and press again.

- **Heading:** "Step N:" ("Bước N:"), a verb, and the result.
- **Actions:** one per sentence, verb first, in the order they are done.
- **Reason:** why it matters, or what goes wrong without it. One or two sentences.
- **Check:** what the reader sees, hears or measures, and what to do if they do not. Every step that can fail needs one.
- **Warning:** before the action it is about, never after.
- **Picture:** what the hands or the screen should look like. A product photo does not count.
- **Size:** if a step has more than about 7 actions, split it. If it has one trivial action, join it to the next.

## Buying guide: the parts, in order

1. The answer: what to buy, for whom, and when to buy nothing.
2. Questions to settle before looking at products: use, full budget, what can be kept, space, how long it must last.
3. The few specs that change the decision, each with "enough for most people" and "pay more when".
4. Picks by budget or by use, each with its main drawback.
5. What must fit or match, and where to look it up.
6. Mistakes that waste money.

Say when prices were checked. Mark our own shop products as ours, and keep them out of the explanations.

## Put it in the editor

Type `/` on an empty line, or use "Add block". Orange text in `[[double brackets]]` must be replaced; one click selects all of it.

In Markdown (AI drafts, `article.md`), these become the same blocks:

| Markdown | Block |
| :-- | :-- |
| `> **Tip:**` / `> **Mẹo:**` | Tip |
| `> **Note:**` / `> **Lưu ý:**` | Note |
| `> **Warning:**` / `> **Cảnh báo:**` | Warning |
| `> **Danger:**` / `> **Nguy hiểm:**` | Danger |
| `> **Check:**` / `> **Kiểm tra:**` | How to check |
| `> **At a glance:**` / `> **Thông tin nhanh:**` | At a glance |
| `> **Bottom line:**` / `> **Chốt lại:**` | Key takeaway |
| `- [ ] item` | Checklist |

A quote without one of these labels stays a quote. The full label list is `LABELS` in `src/features/editor/utils/guideBlocks.ts`.

In Content Studio, choose the format **Tutorial** or **Buying guide**. The outline and writer prompts follow the same structure.

## Review

Read the guide as someone who has never done this. Fix, in this order:

1. **Safety:** each danger is named before the step where it happens.
2. **Order:** no step needs something that a later step introduces.
3. **Preparation:** every tool, file or account used in a step is in the checklist, and the other way round.
4. **Checks:** after each step that can fail, the reader can tell whether it worked.
5. **Promise:** the guide covers everything the title says. A "build a PC" guide that never assembles the PC fails here.
6. **Numbers:** each has a source or is a stated estimate with a range.
7. **Selling:** nothing interrupts the steps to sell something.
8. **Editor check:** the publish drawer lists unreplaced template text, steps out of order, steps without a picture and missing parts. It only advises, and it cannot judge points 1 to 7.

Tell the owner what you changed and what still needs a real photo or a fact from them. **Never publish for them.**

## Where this comes from

[references/guide-patterns.md](references/guide-patterns.md) records what was learned from published PC-building guides. Read it to change this structure or to compare a new example.
