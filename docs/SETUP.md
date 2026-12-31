# Setup

Getting Runo installed and through the first launch.

- [What you need](#what-you-need)
- [Install and start it](#install-and-start-it)
- [The setup wizard](#the-setup-wizard)
- [Running setup again](#running-setup-again)
- [When something is wrong](#when-something-is-wrong)

## What you need

- Windows 10 or 11, or Linux.
- A graphics card. NVIDIA cards run on CUDA, AMD and Intel cards run on Vulkan. The CPU works too, but a song takes several minutes.
- Video memory: about 6 GB for ACE-Step, 8 GB for YuE2 and 9 to 12 GB for ACE Music Flash, depending on the precision you pick.
- Disk space: Flash with its helper models is about 14 to 16 GB. Setup shows the exact size before anything downloads.
- [Node.js](https://nodejs.org) 22.12 or newer and [pnpm](https://pnpm.io) 10.

You don't need Python. Setup grabs a portable copy of uv and makes a small Python environment inside the `bin` folder for the two features that use it, Match a Song and LoRA merging.

## Install and start it

```sh
pnpm install
pnpm dev
```

Then open http://localhost:5173 in your browser. On Windows you can also double click `run.bat`.

The first launch opens the setup wizard on its own.

## The setup wizard

The wizard has six steps across the top: Welcome, Hardware, Models, Storage, Download and Ready. Nothing downloads until you press **Download and install** on the Storage step, so you can click around and go **Back** as much as you want.

### Hardware

<p align="center"><img src="images/setup-hardware.webp" width="900" alt="The Hardware step showing the graphics card, video memory, system memory, free disk space and the engine backend choices"></p>

Runo shows what it found: the graphics card, how much video memory it has, your system memory and the free space on the drive. Under **Run the engine on** it already picked the right backend for your card, marked **Recommended**:

| Choice | When to use it |
|---|---|
| NVIDIA (CUDA) | GeForce and RTX cards |
| AMD or Intel (Vulkan) | AMD and Intel cards, also works on NVIDIA |
| Auto detect | Tries the best backend first and falls back on its own |
| CPU only | No graphics card. Slow |

On Linux, NVIDIA (CUDA) and Auto detect download the CUDA engine when your card is a V100 or an RTX 20, 30 or 40 and the driver is 525 or newer. It is a bigger download because the CUDA libraries come with it, so you don't have to install a toolkit. Other cards, and Windows, get the Vulkan engine, which runs on NVIDIA cards too.

Under the choices there is a plain explanation of what your card can run, for example **What a 12 GB card runs**. Read it, it tells you what setup is going to pick in the next step and why.

> [!TIP]
> On a 12 GB card, Flash's own renderer does not fit next to its composer, so setup turns on **Render with YuE2** for Flash. Flash still writes the song, YuE2 turns it into sound, and it starts playing within seconds. You can turn it off later in Settings, see [Settings](SETTINGS.md#ace-music-flash).

### Models

<p align="center"><img src="images/setup-models.webp" width="900" alt="The Models step with cards for ACE Music Flash, ACE-Step and YuE2"></p>

Pick one or more models. Each card lists what it can do (streaming, covers, mashup, extend and so on), how big the download is and how much video memory it needs. The one that suits your card is already ticked. **What do these words mean?** explains every term on the page if you are new to this.

Further down you can pick which version of a model to get, like the Flash composer. **Stem splitting** is there too, for [Extract Stems](EDITING.md#extract-stems) and Studio. **Stem Fission Small** is already ticked, you can add **Large** or the **UVR models**, or untick everything to skip it. Whichever you take, the small models that remove reverb and echo come with it.

The bar at the bottom always shows how much is going to download and how much space you have.

### Storage

Pick where models and songs go. You can click a drive or type an exact folder. A fast internal drive loads models quicker than a USB one. **Other folders** has the rest (LoRAs, the engine and so on) if you want those somewhere else too.

Press **Download and install** when you are happy with it.

### Download and Ready

The engine, the models and the Python helpers download. Downloads show speed and time left, can be paused and pick up where they stopped if something interrupts them. When it is done, the Ready step starts the engine and makes a short first song so you can hear it working.

## Running setup again

Open Settings and press **Run setup again** in the top right corner.

<p align="center"><img src="images/setup-welcome.webp" width="900" alt="The setup wizard opened again from Settings, titled Add models or change hardware"></p>

Anything already installed is skipped and your songs and settings stay as they are, so this is the easy way to add a model later or switch from Vulkan to CUDA on Linux.

It also updates the engine. When a newer release is out, **Runo engine update** shows up in the download list, and Runo waits for the songs being made to finish before it swaps the engine. If you built the engine yourself, setup leaves it alone.

## When something is wrong

- The engine badge in the sidebar (above Settings) says what the engine is doing. **Setup needed** means something is missing, click it and the wizard tells you what.
- Click the badge while it shows an error to open the engine settings. The **Log** section there has what the engine printed. Copy it into a bug report.
- If a song fails with an out of memory error or your card fills up, open Settings, **Server**, **Engine**, **Video memory** and pick **Low memory**. See [Settings](SETTINGS.md#video-memory).
