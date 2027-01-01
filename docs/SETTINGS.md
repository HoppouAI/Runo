# Settings

What the Settings pages do and when you would change them. Changes save as you go. Rows marked **Restarts the engine** or **Restarts the models** ask first, since anything rendering at that moment gets cut off.

- [How Settings is laid out](#how-settings-is-laid-out)
- [The engine](#the-engine)
- [Video memory](#video-memory)
- [Two graphics cards](#two-graphics-cards)
- [ACE Music Flash](#ace-music-flash)
- [Stem splitting](#stem-splitting)
- [Voice conversion](#voice-conversion)
- [More than one computer](#more-than-one-computer)
- [Imports and writing helpers](#imports-and-writing-helpers)
- [Access](#access)

## How Settings is laid out

The bar across the top has:

- **Personal**: your own defaults for Create, uploads and covers. Everyone sees this one.
- **Connector**: lets Claude, ChatGPT and other AI apps use Runo as you. Everyone sees this one too, see [Connector](CONNECTOR.md).
- **Models**: one page each for ACE Music Flash, ACE-Step, YuE2, **Stem splitting** and **Voice conversion**, plus the **Model picker** page for what people can pick on Create.
- **Server**: **Engine**, **Servers** and **Storage**.
- **AI**: who listens to imports and who writes styles and lyrics.
- **Access**: the site name, Discord sign in, limits and everyone who uses your Runo.

Everything except Personal and Connector is for staff. **Run setup again** in the top right opens the setup wizard, see [Setup](SETUP.md#running-setup-again).

## The engine

<p align="center"><img src="images/settings-engine.webp" width="900" alt="The Engine page showing the Runo engine running, which models are loaded and how much video memory is in use"></p>

All three models run inside one Runo engine. The bar at the top of the Engine page shows whether it is running, which models are loaded, and how much of the card's memory is in use, with these buttons:

- **Free memory** unloads every model that is not making a song right now. Handy before you start a game.
- **Restart** and **Stop** do what they say.

The **Log** section shows what the engine printed. When something fails, this is where it explains itself, so copy it into a bug report.

## Video memory

<p align="center"><img src="images/settings-memory.webp" width="900" alt="The Video memory section with Model memory, Free memory when idle and Load at startup"></p>

| Row | What it does |
|---|---|
| Model memory | What stays on the card between songs. **Keep what fits** is the default. Pick **Low memory** if songs fail with out of memory errors or the card spills into system memory, it keeps one big model loaded at a time |
| Free memory when idle | Unloads every model after nobody has made a song for that long, so games and other apps get the card back. The next song loads them again, which adds a few seconds |
| Load at startup | Which models load as soon as Runo starts, so the first song does not wait. Pick none to keep the card free until you make something |

## Two graphics cards

<p align="center"><img src="images/settings-gpu.webp" width="900" alt="The Graphics card section with the Hardware picker"></p>

**Hardware** picks what every model runs on: CUDA, Vulkan or the CPU. Changing it restarts the engine.

With a second card in the computer, two more choices show up here. Pick a **Second card** and the language models stay on the main card while these move to the second one:

| Model | Moves to the second card |
|---|---|
| Flash | The renderer, the audio decoder and the encoders |
| YuE2 | The audio decoder, SheetSage2 and the audio tokenizer |
| ACE-Step and stem splitting | Stay on the main card |

**Main card** picks which card that is. Both lists show the cards by name, the way the engine sees them. With one card the page just says so, like in the screenshot.

## ACE Music Flash

<p align="center"><img src="images/settings-flash.webp" width="900" alt="The ACE Music Flash page with the language model choices and precision"></p>

The Flash page has three sections:

- **Language model**: which composer Flash uses, and its precision. 16 bit is the release weights and needs about 12 GB, 8 bit about 10 GB and 4 bit about 9 GB. The **Drafter** is a small helper that makes the plan and score stages faster. **Loops** is how many times it runs its middle layers for every token, from 1 to 3. The next song uses the new value, Flash doesn't restart. To add a style on top, pick a Flash LoRA on the Create page instead, see [LoRAs](LORAS.md).
- **Rendering**: the renderer, the decoder and the hiss filter, plus the defaults for writing a score first and for Render with YuE2. **Renderer hears the original** sets how much of a cover's source the renderer hears, up to 80 seconds. Longer carries more of the original over and renders slower.
- **Hearing other songs**: the tokenizers, encoder and transcriber that covers, Extend and Audio Influence use to listen to a song.

<p align="center"><img src="images/settings-flash-render.webp" width="900" alt="The Rendering section with the renderer, decoder and hiss filter, Write a score first and Render with YuE2"></p>

**Render with YuE2** has Flash write the plan, score and music as usual and then lets YuE2's renderer and decoder turn it into sound. On cards with 12 GB or less, Flash's own renderer does not fit next to its language model, so songs would only start playing once they are fully written, while YuE2's renderer fits and starts within seconds. Setup turns it on for those cards. Extend, Replace Section and Start From Recording always use Flash's own renderer. It needs YuE2 installed.

## Stem splitting

What pulls songs apart for [Extract Stems](EDITING.md#extract-stems) and Studio.

| Row | What it does |
|---|---|
| Stem model | **Stem Fission Small** is the default and quick. **Stem Fission Large** is cleaner and takes 7 to 10 times longer. The **UVR models** know more parts, like backing vocals, guitar and piano. If the picked one is missing, Runo uses one you have. The download button on a card gets that model, plus the **UVR reverb remover** and the **echo remover** |
| Remove Reverb | What [Remove Reverb](EDITING.md#remove-reverb-and-echo) in the Edit menu of a stem uses. The **UVR reverb remover** is the default and quick. The **Stem Fission reverb remover** is a lot slower. If the picked one is missing, Runo uses the other. The UVR one goes by stereo width, so wide layered vocals can lose parts. Splits made with Stem Fission, Studio, voice conversions and voice training always use Stem Fission's own for **Remove reverb** once it is installed |
| Echo and effects | The downloads for two more removers. The **echo remover** takes delays and repeats off, and voice conversions and voice training use it too when they remove reverb. The **effect remover** takes everything off in one go, and is for non commercial use |
| Small quality, Large quality | Stem Fission only, each size keeps its own. **Medium** goes over the song once and is the default. **High** is for Large. It goes back over its own stems two more times to clean them up, and takes 3 times as long. **Highest** also doubles the overlap. It takes 6 times as long as Medium on Large and twice as long on Small, which has no cleanup passes |
| Fast splitting | Stem Fission on Medium quality only. Less overlap, so a split takes a bit more than half the time. The other stem and quiet endings can come out a little worse. Off by default |
| Stream stems on Create | Lets people play stems on Create and in the Library before the split is done. Off by default. Studio always does this |
| Match Vocal Effects | The download for the effect listener, two small models that hear which effects are on a vocal. [Match a Vocal](LIBRARY.md#copying-the-effects-of-another-vocal-in-studio) works without it, but then it only measures the sound |
| Turn Into MIDI | The download for the note listener, four small models that hear notes, chords and drum hits. [Turn Into MIDI](LIBRARY.md#turning-audio-into-midi-in-studio) needs it for instruments, drums and full mixes. A single voice works without it |

## Voice conversion

Has one download, the **voice converter**. [Voice conversion](VOICES.md) needs it, and every voice shares it, HSVC and RVC ones. The voices themselves are uploaded by each person on the Voice Conversion page.

**Voice training** is an optional install that lets people [train their own voices](VOICES.md#train-a-voice). When it is in, you can pick the card it uses, let it run while songs are made and let cards under 6 GB try.

**Pretrained models for RVC** shows up once the trainer is in. New RVC voices start from one of these, and people can only pick the ones you installed. See [what each one is](VOICES.md#pretrained-models-for-rvc).

## More than one computer

<p align="center"><img src="images/settings-servers.webp" width="900" alt="The Servers page with Add a server and This computer makes songs too"></p>

Other computers running Runo can make songs for this one, so several songs generate at once.

1. On the other computer, install Runo with its models as usual and start it with `run.bat server`. It prints an address like `http://192.168.1.20:8788` and a key.
2. On your main Runo, open Settings, **Server**, **Servers**, press **Add a server** and paste both.
3. Pick what that computer takes: song generation, encoding and decoding, song analysis, lyric sync, stem separation, voice conversion or voice training.

The queue hands every waiting song to whichever computer is free and has the models it needs. If one drops out, its songs get made somewhere else. Voice conversion works the same way. For voice training, every server trains one voice at a time and your main computer can train another one meanwhile. Install the voice trainer on the server itself, in its own Settings under **Voice conversion**.

A voice stays on the server that has its progress. If the connection drops, the server keeps training and your main Runo picks it up again. Songs still go first there, the training pauses and goes on after. Your recordings and the voice you train further are sent to the server and deleted from it when the voice is done. If it never hears that the training was canceled, it cleans up after two weeks.

**This computer makes songs too** decides whether your main computer keeps making songs or only takes the ones no server can, like YuE2 songs.

Windows may ask to let Node through the firewall the first time. Allow it on private networks.

## Imports and writing helpers

<p align="center"><img src="images/settings-ai.webp" width="900" alt="The AI page with the Imported songs and Writing helpers sections"></p>

- **Imported songs** picks who listens to songs you upload or pull in from YouTube. **Lyrics** writes down the words, **Style description** writes the style text that covers and extensions of the song start from. The same choices are used by Retranscribe and Redescribe in Song Details.
- **Writing helpers** picks who writes when you press **Enhance** on the Styles box or the wand on the Lyrics box. The built in composer runs on your card and needs nothing else.
- **Services** further down is where you set up Gemini, OpenAI, Claude, a local language model, Qwen3-ASR, Whisper, the score agent and Lyric lookup. A choice above stays grayed out until its service is set up.

The engine's own lyrics guess for imports is rough and often wrong about the words, so Qwen3-ASR or a Gemini key is worth setting up. Qwen3-ASR runs on your own card: open it under **Services**, pick Large (2.5 GB) or Small (1.0 GB) and press Download. It was trained on singing and hears 30 languages. Studio's Transcribe button uses it too. Nothing on this page is required, and nothing leaves your computer unless you turn on an outside service yourself.

**Lyric lookup** has Gemini check a published lyric sheet while it transcribes, through your own SearXNG instance. To set it up, switch it on, paste the address of your instance (for example `http://127.0.0.1:8888`) and press **Test**. SearXNG needs its JSON output on: open its `settings.yml`, add `json` to the `formats` list under `search`, and restart it.

## Access

For letting other people use your Runo:

- The site name and icon show in browser tabs, on the sign in page and on shared song cards.
- Discord sign in needs an application from the Discord developer portal. Copy the redirect address shown on the page into its OAuth2 Redirects, then paste the client id and secret back. Link your own Discord before you turn on **Require sign in**, so you stay staff.
- **Approve new accounts** makes new people wait until staff lets them in.
- The queue limit caps how many songs one person can have waiting, and the invite cap is the most songs a normal user can hand out per invite (500 unless you change it).
- **Make full account**, next to anyone who joined with an invite, takes the invite's song limit off them for good. They keep their songs and sign in the same way as before, guests with the key they already have. **Back to invite** undoes it. Staff also see both on the Invites page.

### Invites

**Invites** is in the menu under your name once sign in is on. Set how many songs each person gets, pick what they can see and press **Make invite**, then **Copy link**.

- **What they can see** covers Create, Library, Studio, Voice Conversion, Notes, Guide and Connector. Parts you leave out are gone from the menus, and the server turns them away too. **Change** on an invite switches parts later, also for people already on it. Full accounts and staff always see everything.
- **Turn off** stops new people from joining.
- **Delete** removes an invite for good. It works when nobody joined with it, when everyone on it made all their songs, or when nobody on it used the site for 30 days. People who joined keep their account, songs, song limit and what they can see, but only staff can give them more after that.
