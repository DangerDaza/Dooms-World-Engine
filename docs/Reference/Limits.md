---
tags:
  - dwe/reference
status: on main
updated: 2026-12-14
---
# Limits

How long things can be and how many of each there can be. Anything longer is cut when it is saved; anything beyond the count is dropped.

## Why there are limits at all

Every file DWE reads is checked and tidied as it is loaded, and anything malformed is dropped. A limit on each field is part of that check: it means a damaged or hand-edited file can never make a screen crawl or a prompt overflow. The limits are set well above what play needs. If one gets in your way, say so; they are single numbers in the code.

## Worlds, campaigns, stories, chapters

| What | Limit |
| --- | --- |
| A name or a chapter's title | 80 characters |
| A description ("about") | 2,000 characters |
| A chapter's one-line summary | 200 characters |
| An intro, or a chapter's opening | 6,000 characters |
| Intros kept by one campaign | 40 |
| Players in one chapter | 8 |
| Lorebooks attached to one world, campaign, story or character | 60 |
| Open chapters in a campaign | 1 |
| The start of a description shown on a campaign's card | 280 characters |

See [[Worlds model]], [[Chapter list]] and [[Scene Zero intros]].

## Quests

| What | Limit |
| --- | --- |
| A quest's title | 120 characters |
| What is known about it | 600 characters |
| How it ended | 300 characters |
| "When does it begin?" on a cut | 80 characters |
| Quests in one story, open and ended together | 200 |
| Main quests open at once | 1 |
| Messages read back for what the narrator pointed out | 20 |
| Offers shown over the message box | 3, with the rest in the drawer |
| Ended quests the narrator is reminded of | 6, the latest |

See [[Quests]].

## Characters

| What | Limit |
| --- | --- |
| Description | 8,000 characters |
| Appearance | 2,000 characters |
| Personality | 1,500 characters |
| Quotes | 40, each up to 600 characters |
| Other names | 12 |
| Versions of one character | 40, one for a campaign at most |
| Mood pictures | 60, from a list of 28 named moods plus your own |
| A portrait's longer side | 1,024 pixels (a bigger picture is made smaller) |
| A note on a voice | 300 characters |
| LoRAs of their own | 12, each a name of up to 160 characters and a strength from -4 to 4 |
| Google's standard voices to pick from | 30 |

See [[Character library]], [[Campaign versions]] and [[Voices]].

## Reading aloud

| What | Limit |
| --- | --- |
| Lines read by themselves before it stops and asks | 300 to start with; 100, 600, 1,000 or no limit. Counted from when the page was loaded |
| Speed | 0.75, 0.9, 1, 1.1, 1.25 or 1.5 times normal |
| Lines read of one message | 80 |
| Letters asked of a voice service in one request | 600; a longer line is cut between sentences |
| Sounds kept to be heard again without asking | 120, while the page is open |
| Voices made in DES that can be listed | 200 |
| A reply being written is looked at for finished lines | every 0.9 seconds |
| A finished reply's reading starts after | about a third of a second |
| Through the server part: one request's text | 4,000 letters |
| Through the server part: a voice service is waited for | 90 seconds |
| Through the server part: requests at once for one person | 6 |

See [[Reading aloud]], [[Voices]] and [[Server plugin]].

## Image generation

| What | Limit |
| --- | --- |
| A portrait's shape | Square (1024 by 1024), tall (864 by 1536) or wide (1536 by 864) |
| Style words, and words kept out | 600 characters each |
| LoRAs for every portrait | 12 |
| Pictures being made at once | 1 |
| ComfyUI is waited for | 180 seconds to start with; from 20 to 900 |
| Steps | 25 to start with; from 1 to 150 |
| CFG | 7 to start with; from 0 to 30 |
| A pasted workflow's name | 80 characters |
| What "Write it for me" may write | About 260 tokens, cut to what the Appearance box holds |
| A scene picture by itself | Every 5 replies to start with; from 1 to 50 |
| Messages a scene's description is written from | 12 to start with; from 2 to 40 |
| What the model is shown for a description | 2,400 characters of a message (its end, when it is longer) and 24,000 in all; 8 people at most |
| What the model may write for a description | About 500 tokens; 1,800 characters are kept |
| "Asked of every description" | 1,000 characters |
| A scene picture's longer side, as kept | 1,536 pixels (a bigger picture is made smaller) |
| A scene picture by itself starts | 2.5 seconds after the reply is finished |
| Failures in a row before pictures stop being tried by themselves | 2 |

See [[Image generation]], [[Scene pictures]] and [[How a picture is made]].

## What the narrator is told about the cast

| What | Number |
| --- | --- |
| Quotes sent for one character with each reply | 5 to start with; 1 to 12 in Settings |
| Characters who get a note in one reply | 8, the most recently named first |
| Messages read back for who is in the scene, when a reply has no scene block | 6 |
| Where the note sits | Inside the chat, 4 messages from the end |

See [[Who is in the scene]].

## The scene tracker and the Cast View

| What | Limit |
| --- | --- |
| Facts about the scene that can be asked for | 12 |
| Details about each character that can be asked for | 8 |
| The name of a fact of your own | 32 characters, and 120 for what to put there |
| Read from one block | 16 facts, 24 characters, 12 details each |
| A fact's value | 200 characters; a character's detail 300; a name 80 |
| Characters brought in by hand and remembered on one chapter | 24 |
| Characters shown at once in "Bring someone in" | 30; type to find the rest |

See [[Scene tracker]] and [[Cast View]].

## Items

| What | Limit |
| --- | --- |
| An item's name | 60 characters |
| An item's note | 160 characters |
| How many of one item | 99,999 |
| Boxes in a pack | 16 to start with; 8, 12, 16, 20, 24 or 32 in Settings |
| Boxes in the party stash | 8 to start with; 4, 8, 12, 16 or 24 in Settings |
| Kinds of item one pack's file will keep, whatever the boxes are set to | 64 |
| Changes read from one reply's tag | 12 |
| Recent changes kept | 40, with the last 12 shown |
| How much of a note the narrator is told | 60 characters |
| Where the list of what is carried sits | Inside the chat, 1 message from the end |

See [[Items]].
## Space in the prompt

| What | Number |
| --- | --- |
| The share one kind of text may take | 0% to 90% of the room, set in Settings |
| The shares to start with | Setting 10%, personality 8%, relationships 7%, canon 10%, lorebooks 10%, items and quests 7%, everything else 3%: 55% of the room in all |
| The narrator's rules | No limit. Always sent whole. |
| The least of a piece worth sending when it is cut short | 80 characters. With less room than that left, the piece is left out. |
| Prompts the viewer remembers | 1, the last |

See [[Space limits]] and [[Prompt viewer]].

## Memory

| What | Number |
| --- | --- |
| How often an update runs | Every 10 messages to start with; 2 to 200 in Settings |
| Messages an update reads | The last 20 to start with; 2 to 200 in Settings |
| What one update may bring back | 5 history lines, 8 canon entries, 4 facts for each character, 3 for each pair |
| Workshop characters asked about in one update | 12: the ones you play, then those the messages name |
| A fact | 240 characters |
| How one character stands with another | 320 characters |
| A history line; a canon entry | 200 characters; 500 characters as an update writes them. Yours to make longer in the Canon lorebook. |
| Facts kept for one character in one campaign | 150. Past that, the oldest ones memory wrote make room. The ones you wrote stay. |
| Facts kept about one other character | 30 |
| Characters one character can stand with, in one campaign | 200 |
| Campaigns one character can have a history in | 60 |
| Told to the narrator about a character in the scene | About 1,400 characters, the newest facts first |
| Told about the past of a character you play | About 700 characters |
| Updates kept to look over in the Memory panel | 8 |
| A history entry before the chapter's history carries on in a new one | 2,000 characters |

See [[Canon memory]], [[Memory panel]] and [[Memory tab]].

## Stats

| What | Limit |
| --- | --- |
| A score | 1 to 30, starting at 10 |
| Attributes in the stat list | 20 |
| Skills in the stat list | 24 |

See [[Stats]].

## Dice

| What | Number |
| --- | --- |
| What being practised adds | 2 to start with; 0 to 10 in Settings |
| The number behind a difficulty word | Easy 10, Medium 15, Hard 20, Very hard 25, Nearly impossible 30 to start with; each 1 to 40 in Settings |
| The number to reach when resisting another character | 8, plus the practised bonus, plus their bonus |
| Times in a row a reply carries on by itself after a roll | 3 |
| What could go wrong, on a roll | 200 characters |

See [[Dice]].

## Lorebooks

| What | Limit |
| --- | --- |
| Entries in one book | 3,000 |
| An entry's text | 40,000 characters |
| An entry's title | 160 characters |
| Keywords on an entry | 60, each up to 200 characters |
| A book's name | 120 characters, and only what SillyTavern can keep as a file name |
| A book's note | 2,000 characters |
| Entries drawn in a book's list before it asks you to narrow the search | 200 |

A new entry starts at order 100 and depth 4, the same starting values SillyTavern uses. See [[Lorebook library]].

## The chapter view

| What | Number |
| --- | --- |
| Messages drawn when a chapter opens, and with each "Show earlier" | 30 |
| Messages drawn before the oldest are let go | 150, down to 60 |
| Messages of a finished chapter shown at a time | 40 |
| Your message | 20,000 characters |
| How often "last played" is written | At most every 2 minutes |

See [[Chapter view]] and [[Finished chapters]].

## Saving

| What | Number |
| --- | --- |
| A lorebook entry is written after you stop typing for | 0.6 seconds |
| The copy from DES saves the characters it has brought every | 5 characters |

See [[Lorebooks tab]] and [[Copy from DES]].

## A world's file

| What | Limit |
| --- | --- |
| One picture in a file | About 18 MB. A larger one is left out when the file is read. |
| The version of the format | 1. A file from a newer version is refused, and says to update. |
| Chapters, characters, lorebooks in one file | No limit of the file's own. Each record is cut to its usual limits when it is brought in. |

See [[World file]].

## Replies when the phone locks

| What | Limit |
| --- | --- |
| A finished reply waits to be collected for | 12 hours |
| A reply that failed or was stopped waits for | 10 minutes |
| A reply still running is stopped after | 1 hour |
| The size of one kept reply | 32 MB |
| Replies kept for one person at once | 12 |
| The screen is held awake for one reply for at most | 10 minutes |

See [[Server plugin]] and [[Screen awake]].

## Ids

An id is a short prefix that says what the thing is, then 10 letters and digits. See [[Ids, not names]].

## Related

- [[Worlds model]]
- [[Saved files]]
