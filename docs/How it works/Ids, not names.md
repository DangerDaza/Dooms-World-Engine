---
tags:
  - dwe/how-it-works
status: on main
since: PR 1
updated: 2026-12-12
---
# Ids, not names

Every record in DWE has its own id. Nothing is ever found by its name.

## What it does

When a world, campaign, story, chapter, character, lorebook, entry, stat or skill is made, it gets an id: a short prefix and ten random letters and digits. Everything that points at it uses that id.

| Prefix | For |
| --- | --- |
| `w_` | a world |
| `c_` | a campaign |
| `s_` | a story |
| `ch_` | a chapter |
| `op_` | an intro in a campaign's list (see [[Scene Zero intros]]) |
| `char_` | a character |
| `attr_` | a stat (attribute) |
| `sk_` | a skill |
| `lb_` | a lorebook |
| `le_` | a lorebook entry |
| `it_` | an item in a pack or in the stash |

A campaign's symbol is also kept as an id, and so is a world's set of colours.

## Why it's there

DES kept its data under names. That caused its most stubborn bugs:

- two characters or worlds with the same name collided;
- renaming something broke everything that pointed at it;
- the code had to guess which "Jack" was meant.

With ids, you can have two things with the same name, rename anything at any time, and nothing breaks. It is the first of the DES problems DWE was built to leave behind. See [[Why it was rebuilt]].

## How it works

- Ids are made in one place and are random enough for one person's library.
- Every loader checks that an id has the right shape and drops any record whose id is malformed, and any second record with an id already seen.
- Names are for showing. A record with no name is shown with a fallback such as "Untitled world" or "Chapter 3".

**The one place names still matter** is reading a reply: the narrator writes a speaker's name, and Cast Chat has to find the character with that name. That match is done carefully and never guesses. See [[Speaker marks]] and [[Cast Chat]].

## Rules to keep

- No data keyed by names, anywhere.
- Never rename or reuse a symbol's id.
- Stats and skills are pointed at by id, so renaming one keeps everyone's scores.

## Where it lives

`src/model.js` (`newId`, and the cleaning of every level), `src/library.js`, `src/stats.js`, `src/lorebooks.js`.

## Related

- [[Storage]]
- [[Limits]]
