---
tags:
  - dwe/home
updated: 2026-12-22
---
# Dooms World Engine

This vault holds every part of Dooms World Engine (DWE): what each part does, and why it is there. It lives in the `docs` folder of the DWE repository, so it changes together with the code.

```
World
└ Campaign
  └ Story
    └ Chapter
      └ Chat
```

> [!tip] New here?
> Read [[What Dooms World Engine is]], then [[World, Campaign, Story, Chapter]]. For a picture of how the parts join up, open [[DWE map.canvas|the map]].

> [!tip] Setting DWE up in your own SillyTavern?
> Start with [[What you bring and what DWE does]]: the short list of what DWE expects from you, and everything it takes care of by itself.

## The big picture

- [[What Dooms World Engine is]]: the one-page answer.
- [[What you bring and what DWE does]]: for a player setting it up. What DWE expects from you, what it does by itself, and what sits in between today.
- [[Why it was rebuilt]]: what was wrong with DES and what DWE does about it.
- [[World, Campaign, Story, Chapter]]: the structure everything hangs on.
- [[Three libraries side by side]]: worlds, characters and lorebooks, and why nothing owns anything.
- [[How it sits inside SillyTavern]]: what DWE does itself and what it leaves to SillyTavern.
- [[Ground rules]]: the rules every piece of the build follows, each with its reason.
- [[How the work is done]]: alpha, parallel threads, pull requests.
- [[Glossary]]: the words DWE uses, and what DES called them.

## The screens

What you see and press, in the order you meet them.

| Screen | In one line |
| --- | --- |
| [[Getting around]] | The top bar, the tabs, the way back, the Escape key. |
| [[D button]] | The small D at the edge of the screen that opens DWE from anywhere. |
| [[Worlds screen]] | A row of spheres, one per world. |
| [[Export and import a world]] | A whole world saved as one file, and a file brought back in. |
| [[Campaign cards]] | Inside a world: its campaigns as tall cards with symbols. |
| [[Campaign screen]] | Inside a campaign: its stories, and where you left off. |
| [[Scene Zero intros]] | A campaign's list of ways a story can begin: pick one, pick who plays, and you are in Doom Scroll. |
| [[Chapter list]] | Inside a story: its chapters like a table of contents. |
| [[Starting a chapter]] | Who plays, and how it opens. |
| [[Chapter view]] | Where a chapter is played. |
| [[Doom Scroll]] | How the chat looks there: each speaker's lines with their picture and colours, drawn live. |
| [[When a reply fails]] | A note under your message that says why no reply came, with the raw error behind it, and Send again, which never adds your message twice. |
| [[Cast View]] | Beside the chat: the scene as it stands, and a card for everyone in it. |
| [[Back button]] | On a phone, Back closes whatever is open, or goes up one screen, and asks before it leaves SillyTavern. |
| [[Phone gestures]] | On a phone: swipe from the left for the Cast View as the whole screen, from the right for the Atlas's page, and tap three times for the D button's menu. |
| [[Dice]] | Checks and saving throws in a chapter: a die button by the message box, and rolls the narrator calls for. |
| [[Items]] | What the characters you play carry: a pack each and a shared stash, kept up to date by the narrator. |
| [[Memory panel]] | The quill at the top of a chapter: what memory just noted, to fix or delete. |
| [[Author's Note presets]] | The Note button at the top of a chapter: the chat's own Author's Note to edit, and saved lines like "Do not parrot the user." to put in with a tap. |
| [[Reading aloud]] | Doom Scroll reads the story to you: each character in their own voice, a Narrator for the rest, with voices from ElevenLabs, Google or OpenRouter. |
| [[Ending a chapter]] | End chapter: a last memory pass, a short note for the next chapter to look over, and the next chapter started from it in a fresh chat. |
| [[Finished chapters]] | A finished chapter opens to read, and nothing can change it. |
| [[Quests]] | What a story's characters are working toward: on the story's screen and beside the chat, pointed out by the narrator, decided by you. |
| [[Prompt viewer]] | What DWE added to the last prompt, kind by kind, and what it left out. |
| [[Notification log]] | Every pop-up SillyTavern shows, kept after it is gone, newest at the top, to read again or copy. |
| [[Make this chat a chapter]] | Copies the chat open in SillyTavern into a new chapter. |
| [[How chats open]] | Every chat opens in Doom Scroll, under SillyTavern's top bar, and the last one used opens by itself. |
| [[Ordinary chats in Doom Scroll]] | A SillyTavern chat that is not a chapter, shown in Doom Scroll as it is. |
| [[Workshop]] | The Characters tab: every character, shared by every world. |
| [[Personality tab]] | How a character is and how they talk, kept in front of the narrator. |
| [[Campaign versions]] | A character's own version for a campaign, and how a character belongs to one. |
| [[Memory tab]] | What a character remembers and where they stand with others, a part for each campaign. |
| [[Image generation]] | DWE makes a character's portrait, from SillyTavern's Image Generation or your own ComfyUI. One section of Settings says where pictures come from, and every place a picture is changed leads there. |
| [[Missing portraits]] | A character who comes into a chapter with no picture gets one drawn by themselves after the next reply, once the switch for it is on. |
| [[Scene pictures]] | A picture of the story as it stands, under the reply it was drawn after: asked for on any reply, or drawn by itself every so many replies. |
| [[Copy from DES]] | Copies what you have in DES over, with a preview first: characters with their LoRAs, campaigns, stories and their chats, lorebooks, items, quests, the voices you made and settings. |
| [[Lorebooks tab]] | Every lorebook SillyTavern has on one screen, in folders by where it is attached. They are SillyTavern's own books; nothing is copied. |
| [[Update and branches]] | Update gets the newest Dooms World Engine, and Switch & Reload moves it to another branch, from Settings › Your data, as in DES. |
| [[Settings]] | A list of eight sections, each saying in a line how it stands: Look, Doom Scroll, Playing a chapter, What the narrator is told, Image generation, Reading aloud, Phone and controls, Your data. Every switch and choice DWE has is in one of them. |

## How it works

Under the hood, for when you want to know why something behaves the way it does.

- Saving: [[Storage]], [[Saves across devices]], [[Ids, not names]], [[Worlds model]], [[Character library]], [[Stats]], [[Voices]], [[Lorebook library]], [[Moving the old lorebook copies]], [[World file]]
- Playing: [[Stage card]], [[Playing a chapter]], [[Prompt registry]], [[Space limits]], [[Who is in the scene]], [[Scene tracker]], [[Canon memory]], [[Speaker marks]], [[Carrying a reply on]], [[Lorebook layers]], [[How lore reaches a reply]], [[Parts inside a chapter]], [[How a roll is kept]]
- Inside SillyTavern: [[SillyTavern bridge]], [[Full-screen shell]], [[How screens are built]]
- Pictures: [[How a picture is made]]
- The phone: [[Replies when the phone locks]], [[Server plugin]], [[Server plugin setup]], [[Reply pickup]], [[Screen awake]]
- The look: [[Theme and accent]], [[World spheres]], [[Campaign symbols]]
- Checking the work: [[Tests]], [[Picture tool]]

## Decisions

- [[Decision log]]: what you decided, when, in your own words.
- [[Waiting on Dazia]]: choices Claude made that you have not said yes or no to.
- [[Known gaps]]: what does not work yet, or works only so far.
- [[Not tried for real yet]]: what has only been tested in the workshop, never on your own phone.
- [[Coming next]]: what is being built or planned and is not on main.
- [[Left behind from DES]]: what DWE does not bring over, on purpose.

## Reference

- [[File map]]: every file in the repository and the page that explains it.
- [[Saved files]]: every file DWE writes on your computer.
- [[Settings keys]]: every setting DWE keeps.
- [[Routes]]: every screen's address inside the app.
- [[Limits]]: how long a name can be, how many of each thing.
- [[Pull requests]]: what each pull request added.

## About this vault

- [[How to use this vault]]: opening it in Obsidian, and where to put your own notes.
- [[Keeping this vault current]]: the rule that every change to DWE updates its page here.
