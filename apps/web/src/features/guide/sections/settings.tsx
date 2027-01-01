import { Bullets, GuideSection, Note, P, Path, Table, Terms, Ui } from "../guide-ui";

export function SettingsSection() {
  return (
    <>
      <GuideSection title="How it is laid out" body="A bar across the top. Groups with more than one page open a dropdown, the page you are on shows in its button.">
        <P>
          Everyone gets <Ui>Personal</Ui>, one page that only changes your own songs, and <Ui>Connector</Ui>, where you let AI apps like Claude use Runo for you. Staff also see <Ui>Models</Ui> (one page each for ACE-Step, YuE2 and Flash, plus the Model picker), <Ui>Server</Ui> (Engine, Servers, Storage), <Ui>AI</Ui> (who does each job plus every key, server and local model) and <Ui>Access</Ui> (the site, sign in and everyone who uses it). Everything about one engine lives on its page: its status and start button, its models, the values every song uses and how it uses the graphics card. Changes save as you go. Rows tagged <Ui>Restarts engine</Ui>, <Ui>Restarts YuE2</Ui> or <Ui>Reconnects</Ui> ask before they apply, because anything rendering at that moment gets cut off.
        </P>
      </GuideSection>

      <GuideSection title="Personal" body="Your own defaults for the Create page, audio you bring in, covers and YuE2 planning.">
        <Terms
          rows={[
            { term: "Songs per Create", body: "1 to 4 versions per click. Two is the default and the sweet spot for picking a favourite. The Songs row under More Options on Create overrides it for the form." },
            { term: "Lyrics language", body: "Two letter code the composer writes lyrics in when you leave the box empty. Empty means it picks from your prompt." },
            { term: "Extend length", body: "Seconds added by default when you Extend a song, 5 to 300. You can still drag the marker per song." },
            { term: "MP3 quality", body: "128 to 320 kbps for the playback files. The engine hands over lossless audio and the app encodes the MP3 with LAME, so this never changes what the engine renders. Higher is bigger on disk. WAV downloads are always lossless regardless." },
            { term: "Seed", body: "A fixed number makes the same prompt, model and settings reproduce the exact same song. Multi song runs count up from it. Random picks fresh noise every time. A number typed into the Seed row under More Options wins over this." },
            { term: "Let the composer rewrite the style prompt", body: "On by default. Expands a short Styles line into a richer description before rendering. Turn it off when you want the exact words you typed." },
            { term: "Send the original's key", body: "Passes the key detected in the source to the model, shifted if you change the pitch. Covers already follow the source, so this only helps when the detected key is right. A wrong one can pull the ending off key." },
            { term: "Send the original's tempo", body: "Passes the detected BPM and time signature, scaled if you change the tempo." },
            { term: "Planning", body: "What YuE2 writes before singing. Melody and chords by default, Melody only is what covers use, No plan goes straight to audio. The Planning row under More Options overrides it for the form." },
          ]}
        />
      </GuideSection>

      <GuideSection title="ACE-Step" body="Staff only. Top to bottom: models, the values every song uses, then memory.">
        <Terms
          rows={[
            { term: "Sound models", body: "Installed cards are ready, others have a download button. Clicking a card makes it the default on Create. The Quality chips pick the file size (Q4_K_M up to BF16, Q8_0 by default) and the cards update their size and installed state to match. Covered in detail in the Models section." },
            { term: "Composer and Decoder", body: "The composer cards pick the language model size, custom composers from the models folder show up under them. The decoder cards only appear once a second decoder sits in the models folder." },
          ]}
        />
      </GuideSection>

      <GuideSection title="ACE-Step values" body="The Steps and guidance, Composer writing and Sampler tuning sections on the ACE-Step page. Fixed values that override the sliders for every new song anyone makes on this server. Each row has an Auto switch, leave rows on Auto unless you know what you want.">
        <Terms
          rows={[
            { term: "Diffusion steps", body: "Auto uses 8 for Fast models and 50 for Quality and Studio. On covers the number means steps that actually run after Source Retention is applied, so the engine is asked for more than you set. Fast models stop asking at 32, so a high number plus a high Source Retention lands short of what you typed." },
            { term: "Guidance", body: "Prompt adherence for Quality and Studio models. Around 2 to 3 is safe, higher follows the prompt harder but garbles cover vocals fast. Fast models ignore it. Overrides what Style Influence would set." },
            { term: "Shift", body: "Timestep schedule. 3 for Fast, 1 for Quality and Studio. Higher puts more effort into the big picture, lower into details." },
            { term: "Solver", body: "Euler is deterministic and the default. SDE adds a little randomness per step. DPM++ 3M and STORK 4 are higher order solvers that can sound cleaner at low step counts." },
            { term: "Temperature", body: "Same thing as Weirdness, as a raw number. 0.85 is the default." },
            { term: "Tag guidance", body: "Same thing as Style Influence for the composer. 2.5 is the default." },
          ]}
        />
        <Note kind="warning" title="A set value beats every slider">
          Guidance with a number switches off Style Influence for the render, the composer's Temperature and Tag guidance with a number switch off Weirdness and Style Influence for the composer, and Diffusion steps with a number makes Quality and Studio models run that count instead of 50. If songs suddenly sound worse for everyone or the sliders seem dead, check here first and flip the rows back to Auto.
        </Note>
      </GuideSection>

      <GuideSection title="ACE-Step memory" body="The Memory and speed section at the bottom of the ACE-Step page.">
        <Terms
          rows={[
            { term: "Decode tile", body: "How much audio the codec turns into sound at once, the last step of every song. Large needs about 9 GB of free video memory, Medium about 4.5, Small about 2.5. Auto is Large except on Vulkan, where it is Medium. Pick a smaller one if the engine dies while the sidebar says Decoding audio, the song itself was already rendered by then." },
            { term: "Start the engine with Runo", body: "On by default. Off means the engine boots the first time you hit Create instead." },
            { term: "16 step Studio", body: "Runs Studio and XL Studio at 16 steps instead of 50 for everyone. Much faster, may sound rougher. A Diffusion steps value on the same page still wins." },
          ]}
        />
      </GuideSection>

      <GuideSection title="YuE2" body="Staff only. Same layout as ACE-Step.">
        <Terms
          rows={[
            { term: "Parts", body: "What YuE2 needs (model, codec, transcriber, tokenizer) with install state and sizes, and which model, decoder, transcriber and tokenizer it uses. Missing parts come from Setup. YuE2 stays unloaded until the first YuE2 song and keeps its weights loaded afterwards." },
            { term: "Render quality", body: "Fast is 16 flow matching steps, Quality is 32. Only the final render phase changes. The Render Quality row under More Options still picks per song." },
            { term: "Covers and scores", body: "The reference clip that Audio Influence controls, and the Score writer that lets a chat model write the score YuE2 sings." },
            { term: "Compact memory", body: "Stores YuE2's working memory in a smaller format, halving what long songs need while composing. Asks first, then restarts YuE2." },
          ]}
        />
      </GuideSection>

      <GuideSection title="ACE Music Flash" body="Staff only. Loaded inside the Runo engine by the first Flash song.">
        <P>Installed parts lists every Flash file and whether it is there. Language model picks the fine-tune, precision, loops and the drafter, rows tagged Restarts Flash reload it. Writing and rendering holds the score first switch and the sampler. Hearing other songs is how covers, Extend and Audio Influence listen to a source song, plus the Voice and sound from a song button.</P>
      </GuideSection>

      <GuideSection title="Stem splitting" body="Staff only. What pulls songs apart for Extract Stems and Studio.">
        <Terms
          rows={[
            { term: "Stem model", body: "Stem Fission Small is the default and quick. Large is cleaner and takes 7 to 10 times longer. The UVR models know more parts, like backing vocals, guitar and piano. If the picked one is missing, Runo uses one you have. The download button on a card gets that model, plus the UVR reverb remover and the echo remover." },
            { term: "Remove Reverb", body: "What Remove Reverb in the Edit menu of a stem uses. The UVR reverb remover is the default and quick, the Stem Fission one is a lot slower. If the picked one is missing, Runo uses the other. The UVR one can take parts of wide layered vocals along. Splits made with Stem Fission, Studio, voice conversions and voice training always use its own once it is installed." },
            { term: "Echo and effects", body: "The downloads for two more removers. The echo remover takes delays and repeats off, and voice conversions and voice training use it too when they remove reverb. The effect remover takes everything off in one go, and is for non commercial use." },
            { term: "Small quality and Large quality", body: "Stem Fission only, each size keeps its own. Medium goes over the song once and is the default. High is for Large. It goes back over its own stems two more times to clean them up, and takes 3 times as long. Highest also doubles the overlap. It takes 6 times as long as Medium on Large and twice as long on Small, which has no cleanup passes." },
            { term: "Fast splitting", body: "Stem Fission on Medium quality only. Less overlap, so a split takes a bit more than half the time. The other stem and quiet endings can come out a little worse." },
            { term: "Stream stems on Create", body: "Lets people play stems on Create and in the Library before the split is done. Off by default. Studio always does this." },
            { term: "Match Vocal Effects", body: "The download for the effect listener, two small models that hear which effects are on a vocal. Match a Vocal in Studio works without it, but then it only measures the sound." },
            { term: "Turn Into MIDI", body: "The download for the note listener, four small models that hear notes, chords and drum hits. Turn Into MIDI in Studio needs it for instruments, drums and full mixes. A single voice works without it." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Model picker" body="Staff only. The default model and what the model picker on Create offers.">
        <P>Installed models are grouped by engine. Make default sets what Create starts on, the current one wears a Default tag. Every installed model has a switch. Turning one off hides it from the picker on Create, it stays installed and Studio tools keep using it. The pencil opens a name and description box that replaces what the picker shows, leave them empty for the default. The preview next to the list shows exactly what people will see.</P>
      </GuideSection>

      <GuideSection title="Engine and Servers" body="Staff only. What every model shares.">
        <Terms
          rows={[
            { term: "Runo engine", body: "ACE-Step, YuE2 and ACE Music Flash all run inside one Runo engine. The bar at the top of the Engine page shows whether it is running, which models are loaded and how much of the graphics card's memory is in use, and has Free memory, Restart and Stop buttons. Free memory unloads every model that is not making a song right now, handy before starting a game. Each model starts on its own the first time a song needs it." },
            { term: "Hardware", body: "Auto picks CUDA on Nvidia, Vulkan elsewhere. Force one if Auto guesses wrong. Changing it asks first, then restarts the Runo engine. The CUDA engine download is for Linux with a V100 or an RTX 20, 30 or 40 card, everywhere else setup installs the Vulkan one, which runs on NVIDIA cards too. Run setup again to update the engine when a newer one is out." },
            { term: "Model memory", body: "What stays on the graphics card between songs, for every model. Keep what fits, the default, keeps models loaded while they fit. When a Flash song does not fit with both its parts loaded, the composer runs first and the sound model loads after it. Low memory keeps only one big model on the card at a time, for 6 and 8 GB cards, and every song reloads. Keep everything never unloads and needs a big card. Whatever you pick, when one model needs room the others give up the parts no song is using." },
            { term: "Free memory when idle", body: "Unloads every model once nobody has made a song for that long, so games get the card back. The next song loads them again, which adds a few seconds." },
            { term: "Load at startup", body: "Pick which of ACE-Step, YuE2 and Flash load as soon as Runo starts, so the first song does not wait. Any mix works, or none to keep the card free. The rest load the first time you use them. Setup asks this too. With Low memory ACE-Step only loads its composer early." },
            { term: "Engine log", body: "On the Engine page. Live output from the Runo engine, each model's lines are tagged. This is where errors explain themselves. Copy it into a bug report." },
            { term: "Servers", body: "Other computers can make songs and do side work for this one. On each of them install Runo with its models as usual, then start it with run.bat server. It prints an address like http://192.168.1.20:8788 and a key, and its own Servers settings show them too with copy buttons. Under Settings, Servers on the main Runo, pick Add a server and paste both, then choose what that server takes: Song generation, Encoding and decoding, Song analysis, Lyric sync, Stem separation, Voice conversion and Voice training. For training, install the voice trainer in the server's own settings. Each server trains one voice at a time, and a voice stays on the server that has its progress. The queue hands every waiting song to whichever machine is free and has its models, this computer included unless you turn that off, so several songs generate at once. A server makes one ACE-Step song and one Flash song at a time, YuE2 songs always stay here. Anything a server cannot do, or everything while it is offline, runs somewhere else like before. Windows may ask to let Node through the firewall the first time, allow it on private networks." },
          ]}
        />
      </GuideSection>

      <GuideSection title="AI" body="Server, staff only. Who listens and who writes, plus optional outside services. Nothing here is required.">
        <P>
          The top of the page picks who does each job. The <Ui>Imported songs</Ui> rows pick who listens to songs you upload and who writes down their lyrics and their style description. The <Ui>Writing helpers</Ui> rows pick who does the writing when
          you press <Ui>Enhance</Ui> on the Styles box or the sparkle button on the Lyrics box. Under them, <Ui>Services</Ui> lists Gemini, OpenAI, Claude, Local LLM, Qwen3-ASR, Whisper, Score agent and Lyric lookup with a dot that turns green once each one is
          set up. Click one to set it up on the right. A choice in the jobs rows stays grayed out until its service is ready.
        </P>
        <Terms
          rows={[
            { term: "Built in composer", body: "The ACE-Step language model that already plans your songs. Runs on your GPU, takes 5 to 10 seconds, needs nothing else installed. It writes well but only loosely follows a specific request, so a punk anthem about a bicycle may come back as a punk anthem about something else." },
            { term: "Gemini", body: "Sends your prompt (and your lyrics, plus the attached song's description on a cover, for Enhance) to Google. Much better at doing exactly what you asked and at keeping every word of your style prompt. Only selectable once a key is saved under Services, Gemini." },
            { term: "OpenAI", body: "Runs the helpers with an official OpenAI key, or on your own OpenAI compatible server like LM Studio, Ollama or llama.cpp. Also transcribes uploads when you pick it for Lyrics, with whisper-1 by default. Follows requests closely." },
            { term: "Score agent", body: "The model behind Revise on YuE2 songs. Any server that speaks the OpenAI API, the buttons fill in OpenAI, Gemini, OpenRouter or LM Studio. Save the address, a key if the server wants one and the model name, or load the model list. The song's score, style and lyrics plus what you asked for go to that server. Models that think before answering write much cleaner scores." },
            { term: "Local LLM", body: "Runs a language model right on your machine, nothing leaves your computer. Follows requests closely like Gemini. Pick one of the model cards and a quality, the file downloads into its own models folder next to the engine models, then loads onto your GPU the first time a helper needs it and frees its memory when a song renders or after five minutes idle. A helper refuses to run while a song is queued or rendering, so the two never share the memory." },
            { term: "Transcription providers", body: "Automatic uses Gemini with a key saved under Services, Qwen3-ASR when it is installed, and the built in analysis without either. The built in analysis alone is rough and often wrong about the words. Whisper runs the Whisper model on your machine, or a server that speaks the OpenAI transcription API. OpenAI sends the audio to OpenAI's cloud or your own server. Lines heard by Whisper or OpenAI are organized into sections by the Local LLM model card, Qwen3-ASR does not need it. Transcribe in Studio uses the same choice. A song render waits for a running transcription to finish before it starts." },
            { term: "Gemini only", body: "Staff only. Skips the engine's own listening step, which is most of the 40 seconds an import takes, and lets Gemini write both the lyrics and the style description. Needs a Gemini key. Tempo, key and time signature stay blank on imports while it is on. It overrides the Lyrics and Style description choices." },
            { term: "Style description", body: "Who writes the Styles text for an import. The built in analysis is the engine's own listen and is often vague or plain wrong about the instruments. Gemini listens to the file and writes a proper style prompt instead, in the same shape the Enhance button produces. Also powers Redescribe in Song Details." },
            { term: "Lyric lookup", body: "Gemini searches your own SearXNG instance for a published lyric sheet, opens the pages that match the song you uploaded and checks them against the recording while it transcribes. What is actually sung always wins, so covers, live takes, edits and parodies keep their real words and a sheet only fills in words that were hard to make out. If the first search brings back the wrong song it rewrites the query and tries once more. Needs the toggle on, a Gemini key and the address of a SearXNG whose JSON output is switched on. Costs one extra Gemini call per import, and it runs on Retranscribe too." },
            { term: "Qwen3-ASR", body: "Writes down what is sung right on your GPU, a whole song takes a few seconds. Pick Large (2.5 GB) or Small (1.0 GB) and press Download. It was trained on singing and on songs with music, in 30 languages. Lines that come back later in the song are marked as the chorus. Install Lyric sync too, then it can tell where a line ends from the pauses in the singing." },
            { term: "Whisper", body: "Turbo is the default, a 1.6 GB download that handles singing and many languages well. Small is fine for clean recordings. The voice activity detector rides along with either download and keeps the transcription from inventing lines in instrumental parts. Or point at your own server that speaks the OpenAI transcription API, like speaches, faster-whisper-server or Groq: save the address, an optional key and the model." },
            { term: "Gemini key", body: "Paste a Google AI Studio API key and uploaded songs get their lyrics transcribed properly, credited to the artist with the real title when the song is recognised. Also powers Retranscribe in Song Details. The key stays on this computer, only the audio of the song you upload or the text you ask about is sent." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Storage" body="Server, staff only. Where the bytes are.">
        <Table
          head={["Folder", "What is in it", "Clearable"]}
          rows={[
            ["Songs", "Playback MP3s and the saved engine audio that makes songs editable.", "No, use the trash"],
            ["Uploads", "Original files you added, kept until the import finishes.", "Yes"],
            ["Voices", "Saved singer references.", "No, delete voices in the Library"],
            ["WAV cache", "Decoded WAV downloads, rebuilt on demand.", "Yes"],
            ["Waveform cache", "Waveform shapes for the audio cards, rebuilt on demand.", "Yes"],
            ["Scores", "Melodies YuE2 transcribed from cover sources, one per song and Score choice, rebuilt on demand.", "Yes"],
            ["Conversion vocals", "Vocals pulled out for voice conversions, so the next one on the same audio starts right away. Kept for two weeks after you last used them.", "Yes"],
            ["Link players", "Shared songs as small videos, so they play inside Discord. Made again when a link is posted.", "Yes"],
            ["Logs", "Engine output for bug reports.", "Yes"],
            ["Temporary files", "Scratch space, safe to clear when nothing is running.", "Yes"],
            ["Models", "Downloaded sound models and composers, plus the YuE2 files in their own subfolder.", "No, delete files from the folder"],
            ["Writing helpers", "The local language model files the writing helpers load.", "No"],
            ["Whisper", "Transcription models and the voice detector.", "No"],
            ["LoRAs", "Style add-ons for the sound models.", "No, delete them in the Library LoRAs tab"],
            ["Engine", "The music engine binaries, YuE2 in its own subfolder.", "No"],
          ]}
        />
        <P>The data folder path at the top has a copy button. Everything Runo makes lives under it, so backing that folder up backs up your whole library.</P>
      </GuideSection>

      <GuideSection title="Access" body="Server, staff only. The site, sign in, limits and everyone who uses it, on one page.">
        <P>The site name and icon show up in browser tabs, on the sign in page and on shared song cards. The public address is used for shared links and Discord sign in. Discord sign in needs an application from the Discord developer portal: copy the redirect address shown there into its OAuth2 Redirects, then paste the client id and secret back. Link your own Discord before turning on Require sign in so you stay staff. Approve new accounts makes new people wait until staff lets them in.</P>
        <P>The queue limit caps how many creates one person can have waiting, and the invite cap is the most songs a normal user can hand out per invite. Staff are never limited. The list below shows everyone with their role, people waiting to be let in come first, and a search box shows up once the list gets long.</P>
        <P>Make full account, next to anyone who joined with an invite, takes the invite's song limit off them. They keep their songs and sign in the same way as before, guests with the key they already have. Back to invite undoes it. Staff see the same button on the Invites page.</P>
      </GuideSection>

      <GuideSection title="Invites" body="In the menu under your name, once sign in is on. Everyone who can make invites sees their own here.">
        <P>
          Set how many songs each person gets, pick what they can see and press <Ui>Make invite</Ui>, then <Ui>Copy link</Ui>. The parts you can pick are Create, Library, Studio, Voice Conversion, Notes, Guide and Connector. Parts you leave out are gone from the menus and the server turns them away too. <Ui>Change</Ui> on an invite switches parts on and off later, also for people already on it. Full accounts and staff always see everything.
        </P>
        <P>
          <Ui>Turn off</Ui> stops new people from joining. <Ui>Delete</Ui> removes an invite for good, and works when nobody joined with it, when everyone on it made all their songs, or when nobody on it used the site for 30 days. People who joined keep their account, songs, song limit and what they can see.
        </P>
      </GuideSection>

      <GuideSection title="Links on Discord" body="What people see when a link to your site is posted in a chat.">
        <P>A shared song plays right in the chat, with who shared it, length, tempo, key and model under it and buttons to listen on the site and download. The full style and lyrics are there too, as pictures so nothing gets cut off, unless you turned them or downloads off in Share Settings. An invite shows who sent it, how many songs it gives and what it opens. Any other page only shows its name and what it is for, never what is on it.</P>
      </GuideSection>

      <GuideSection title="Setup wizard" body="Staff get a Run setup again link at the top right of Settings. It is the same wizard that ran on first launch.">
        <Bullets
          items={[
            <>On a fresh install staff land on it automatically. It checks your graphics card, video memory and free disk space, picks the matching engine backend, then offers Starter, Balanced and Studio model sets (the one that fits your card is marked Recommended) or a Custom pick, with a quality suggested for your card. Stem Fission Small is ticked for stem splitting, add others or untick it to skip stems. Downloads show speed and time left, can be paused, retried or left running in the background, and the last step starts the engine.</>,
            <>Running it again is safe. Installed items are skipped, so it is the quickest way to add several models at once.</>,
            <>
              If the sidebar badge says <Ui>Setup needed</Ui>, something core is missing. The wizard tells you what.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Resetting">
        <P>
          Most settings pages have a reset button at the bottom that only touches that page. There is no global reset. Deleting the data folder under <Path parts={["Settings", "Storage"]} /> with the app closed starts completely fresh, including your library, so do not.
        </P>
      </GuideSection>
    </>
  );
}
