---
tags:
  - dwe/screen
status: on main
since: PR 23
changed: PR 40
updated: 2026-12-14
---
# Export and import a world

Saves a whole world as one file on your device, and brings such a file back in, here or in another SillyTavern.

![[world-export-desktop.webp]]

## What it does

### Export

On the [[Worlds screen]], the panel under the middle world has an **Export** button.

The Export screen first looks through the world. It reads every chapter's chat once and changes nothing. Then it says what would go into the file, and lets you choose:

- **Chapters.** The chapters and their chats, ticked to start with. Untick it to hand the world to someone without what you played in it. The campaigns, the stories and the [[Scene Zero intros]] go either way.
- **Characters.** One of three:
  - the ones in this world: those who play in a chapter, those tied to one of its campaigns, and those a chapter's text names. This is the choice already made;
  - only the ones who play in it or are tied to one of its campaigns;
  - every character in the [[Workshop]].
- **Their pictures.** Portraits and mood pictures, ticked to start with.

Every lorebook the world, its campaigns, its stories or those characters link to goes in as well, with its contents, read from SillyTavern as the file is made. So the file is whole by itself: it can be opened in another SillyTavern that has none of those books. The numbers on the screen follow your choices as you make them.

**Make the file** puts it together and hands it to your browser, which saves it where it keeps downloads. The file is named after the world and the day, and its name ends in `.dweworld`. The screen then shows what is in it, with a **Save the file** button in case the browser did not save it by itself, and **Make it again** to change the choices.

If something could not be read (a chat that was deleted in SillyTavern, a picture file that is gone), the screen says which, and the file is still made without it.

### Import

Under the row of spheres on the [[Worlds screen]] is **Import a world**. [[Settings]], under Your data, has the same button.

Pick a file. The screen reads it and shows what it holds **before anything is brought in**: the world's name, when the file was made, how many campaigns, stories, chapters, chats, characters, pictures and lorebooks.

![[world-import-desktop.webp]]

Then it says what pressing **Import** would do, part by part:

- **The world.** If you do not have it, it is added as it is. If you already have it, you choose: add the file's **beside** yours, under the name "… (imported)", which is the choice already made, or put the file's **in place of** yours.
- **Characters.** New ones are added to the Workshop. Ones you already have that are the same are left alone. Ones you have that **differ** are named, and you choose: **keep mine**, the choice already made, or **use the file's**.
- **Lorebooks.** Lorebooks are SillyTavern's own, so these go to SillyTavern. A book SillyTavern does not have is added to it. One of the same name that says the same is left alone. One of the same name that **differs** is named, and you choose: **keep mine**, the choice already made, or **use the file's**, which writes over that SillyTavern book and is asked about first.

Anything that would replace something of yours is **asked about first**, in one sentence that names it: "This replaces your world … and 1 character with what is in the file. That can't be undone." **Go back** does nothing.

Chats always come in as **new chat files**. A chat you already have is never written over, even when you replace the world: the file's chat gets a name of its own.

When it is done the screen says what came in, with a button to open the world.

On a phone the screens are the same, one thing under the other:

![[world-import-phone.webp]]

### When a file is not right

- A file that is not a world file is refused in plain words, and nothing is read from it.
- A file made by a newer DWE than yours is refused, and says to update.
- A file that was cut short (a download that stopped) is still read as far as it goes. The screen warns that its end is missing, and a chapter whose chat did not arrive comes in with its name and summary only.
- If an import stops halfway (the connection drops), no half a world appears, and nothing of yours is lost. Press **Import** again and it carries on.

## Why it's there

On 12 Dec 2026 Dazia was offered "World export: save a whole world, with its characters and lorebooks, as one file for backup or sharing", in a list of things to build, and answered:

> [!quote] Dazia, 12 Dec 2026
> "All of those except four are good to go."

There was no way to keep a world safe except copying files by hand, and no way at all to give a world to someone else.

The rule that an import never replaces anything unless you choose it was set when the work was handed out. A backup you are afraid to load is no backup.

## How it works

- The file is plain text, one record on each line. See [[World file]] for what is in it.
- Who belongs to a world is worked out from ids: a chapter's players, and a character's version for one of its campaigns. Until every character is tied to its campaigns that way, the characters a chapter's text names are offered too, and the screen says so. A name counts only when written with its capital, so "Hope" is the character and "I hope so" is not.
- A world brought in beside yours gets new ids for itself and everything in it, so the two never share a campaign, a chapter or a chat.
- The import writes pictures and chats first, then lorebooks, then characters, and the world last. A world only ever appears with everything it points at already there.
- Your world is not replaced while one of its chapters is the chat open in SillyTavern. The screen says to open another chat first.

## Rules to keep

- **An import never writes over anything unasked.** Not a world, a character, a lorebook, a chat or a picture file. Whatever would be replaced is named and asked about first.
- **Reading a file writes nothing.** Only Import does.
- **Export only reads.**
- Nothing from a file is ever put on the screen as markup. Names are shown as text.
- A file can only bring in a character's own pictures, never a file under another name.

## Waiting on Dazia

Told in the plan, not answered:

- **Chats are in the file unless you untick them.** The question was asked: should a file hold what you played, by default?
- **Which characters go.** The ones a chapter's text names are in the first choice, because few characters are tied to a campaign yet. When they all are, that choice could go.
- **A world you already have comes in beside it,** as "… (imported)", unless you choose "in place of mine".
- **"Keep mine" is the choice already made** for characters and lorebooks that differ.
- **Only a chat's author's note comes along** from its settings in SillyTavern. Variables and other extensions' data stay behind.
- **The name ends in `.dweworld`,** and the file is one text file, not a zip.

## Known gaps

- **Pictures inside chat messages are not in the file.** Only characters' portraits and mood pictures are. That includes [[Scene pictures]]: the chat comes over with each picture's tag, but not the picture's file, so each shows as a line saying its file is gone.
- **A character's memory and anything else kept in a file of its own** is not in the file until that part is given a place in it. A story's Canon lorebook is in the file, being a lorebook. See [[World file]] and [[Canon memory]].
- **A file made before 13 Dec 2026** (when DWE kept its own copies of lorebooks) still opens. Its lorebooks become SillyTavern books under their own names, made safe for a file name where needed.
- **Settings are not in the file,** nor characters and lorebooks no world uses (unless you take every character).
- **Chats left behind.** Replacing a world, or an import that stopped halfway, leaves the earlier chat files in SillyTavern under the stage card. They are not shown anywhere in DWE and not removed.
- **Chat messages from someone else's file are taken as they are,** like any chat file given to SillyTavern.
- Not tried in your own SillyTavern, on a phone, or with a large world. See [[Not tried for real yet]].

## Where it lives

`src/worldFileScreens.js` (the two screens), `src/worldFileActions.js` (what their buttons do), `world-file.css`, `src/worldScreens.js` (the two buttons on the Worlds screen), and underneath `src/worldFile.js`, `src/worldFileExport.js` and `src/worldFileImport.js`.

## Related

- [[World file]]
- [[Worlds screen]]
- [[Storage]]
- [[Saved files]]
- [[Copy from DES]]
