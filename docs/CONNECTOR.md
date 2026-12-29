# Connector

Runo has an MCP server built in, so Claude, ChatGPT, Claude Code, Codex, Cursor and other AI apps can use it for you. Ask for a song, a cover or a whole Studio project in plain words, and it shows up in your library.

- [Connecting an app](#connecting-an-app)
- [Keys](#keys)
- [What it can do](#what-it-can-do)
- [Studio](#studio)
- [For the person running the server](#for-the-person-running-the-server)
- [When it does not connect](#when-it-does-not-connect)

## Connecting an app

Open **Settings**, then **Connector**. The page has the address to copy and the steps for each app. The address is your Runo's address with `/mcp` at the end, like `https://runo.example.com/mcp`.

- **Claude** (web, desktop, phone): **Customize**, **Connectors**, **Add custom connector**, paste the address, then press **Connect**.
- **ChatGPT**: turn on **Developer mode** under **Settings**, **Apps**, **Advanced settings**, then create an app with the address and pick OAuth. What it may do depends on your ChatGPT plan.
- **Claude Code**: `claude mcp add --transport http --scope user runo https://runo.example.com/mcp`, then `/mcp` inside Claude Code to sign in.
- **Codex**: `codex mcp add runo --url https://runo.example.com/mcp`, then `codex mcp login runo`.
- **Cursor and others**: add a remote server with the address. Pick streamable HTTP if it asks.

The app opens a Runo page that asks if it can use your account. **Full access** lets it make, change and delete things like you can. **Only look** lets it search and check things but not change anything. You can remove an app on the same Settings page at any time, and it stops working right away.

If your Runo has no sign in and the app runs on the same computer, there is nothing to sign in to. The address on its own is enough.

## Keys

For scripts and apps that can't sign in, make a key under **Keys** and send it as a header:

```
Authorization: Bearer runo_...
```

A key is shown once. It only works on the connector, not on the rest of the site, but anyone who has it can use your account through it.

## What it can do

- **Make songs** from styles and lyrics or from one line, on any installed model, with a tempo, key, length, seed, voice or LoRA.
- **Work from songs you have**: covers, remixes, mashups, extending, replacing a part, sampling, joining, remastering, adding a part, splitting stems and mastering. Each model can do different things, and the app is told which.
- **Look after the library**: search, rename, edit lyrics, workspaces, playlists, notes, sharing, uploads and YouTube imports.
- **Follow the queue**: see what is rendering, wait for it and cancel it.

It works as your account. Songs count toward your limits, and it can't reach staff pages or anyone else's songs.

## Studio

The app can do nearly everything you can do by hand:

- start projects, or open a song or its stems as one
- add, rename, reorder, group, color and delete tracks
- write chords, melodies, bass lines and drum patterns, and load sampler pads
- cut, move, copy, loop, reverse and fade clips, and change their pitch and speed
- tune vocals, by key or note by note, with humanize, vibrato, throat and the other finer settings
- add effects, switch them on for only one part, and draw automation
- mix, master, check the loudness and export

If the project is open in your browser you see each change as it happens. You can keep editing at the same time, both sets of changes are kept, and Undo takes back what the app did.

A project it deletes goes to the trash for 30 days. In a project someone else invited you to, it can only do what you are allowed to do.

AI apps can't really hear your song. They get the tempo, key, loudness and notes that Runo measures, so tell them what sounds off.

They can also read a [mixing and mastering guide](mixing/README.md) written for Studio, one topic at a time. It covers vocals, EQ, compression, low end, loudness, remixing and more. The settings in it are places to start, so listen before you keep them.

## For the person running the server

- **Let other apps connect** at the top of the Connector page turns it all off at once. Connections are kept for when you turn it back on.
- Claude and ChatGPT connect from the internet, so they need a public https address. Set it on the **Access** page and turn on Discord sign in.
- If you use a reverse proxy, send `/mcp`, `/oauth` and `/.well-known` to Runo too. If it already sends the whole site to Runo, there is nothing to do.

## When it does not connect

- **The app says it can't reach the server**: open the address in a browser. It should take you to the Connector page. If it does and the app still can't connect, something in front of Runo may be blocking it. On Cloudflare, check **Security**, **Events** for blocked visits to `/mcp`, `/oauth` or `/.well-known`.
- **It keeps asking you to sign in**: remove the connector in the app, remove it under **Connected apps** in Runo, and add it again.
- **Some tools are missing**: you picked **Only look**. Connect it again with **Full access**.
