---
tags:
  - dwe/big-picture
status: on main
since: PR 1
updated: 2026-12-12
---
# World, Campaign, Story, Chapter

The structure everything in DWE hangs on. Dazia set it on 10 Dec 2026.

```mermaid
flowchart TD
    W[World] --> C[Campaign]
    C --> S[Story]
    S --> Ch[Chapter]
    Ch --> Chat[Chat in SillyTavern]
```

## The levels

| Level | What it is | What it keeps |
| --- | --- | --- |
| **World** | A place: a planet, a city, a realm, a land or a station. There can be many. | Name, description, its kind and colours (how its [[World spheres\|sphere]] is drawn), its lorebooks, and its campaigns. |
| **Campaign** | One run of play in that world. A world can have many. | Name, description, a [[Campaign symbols\|symbol]], its lorebooks, its stories, and its [[Scene Zero intros]]: the ways a story in it can begin. |
| **Story** | An umbrella that keeps related chapters together, such as one character's run or one arc. | Name, description, its lorebooks, its chapters in order, its quests, and its own copy of the intro it began with. |
| **Chapter** | One stretch of play. What DES called a scene. | Title, whether it is open or finished, who plays it, its chat's file name, a one-line summary, when it started, ended and was last played. |
| **Chat** | The chapter's messages. | An ordinary SillyTavern chat file on the hidden [[Stage card]]. |

Picking a chapter enters its chat, in the [[Chapter view]].

## Why this shape

DES was built round character cards and scenes. Dazia wanted the world to come first: you choose where you are, then which campaign, then which story, and only then the chat. Several characters in one world is simply several campaigns or stories.

A story exists so that chapters with the same or different player characters can sit under one heading.

## What each level tells the narrator

Each of world, campaign and story has a **description**. In every chapter the narrator is told the descriptions of the world, the campaign and the story that chapter sits in, plus who the player characters are. See [[Prompt registry]]. So a description is not a note to yourself: it is what the AI knows about that level.

## Rules built into the structure

- **One open chapter per campaign.** All of a campaign's stories are counted together. Every other chapter is finished and can only be read. See [[Chapter list]] and [[Finished chapters]].
- **Nothing ties a campaign to a character.** A chapter records who plays it, picked when it is started, and that is all.

> [!quote] Dazia, 11 Dec 2026
> "campaigns are not locked to characters." and "I don't want to make a ruling on it either way. I just don't want you to create a dependency for a character that we don't need"

- **Characters and lorebooks are not inside this tree.** They are libraries beside it. See [[Three libraries side by side]].

## Where you see it

[[Worlds screen]] › [[Campaign cards]] › [[Campaign screen]] › [[Chapter list]] › [[Chapter view]]. The breadcrumb at the top of every screen follows the same path. See [[Getting around]].

## Where it lives

`src/model.js` holds the whole structure as plain data and functions. See [[Worlds model]].

## Related

- [[Three libraries side by side]]
- [[Storage]]
