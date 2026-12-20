# Runo on NixOS

The flake ships a service module that runs Runo headless as a systemd service, with the app, the engine and the sandbox wired for you. State lands under `/var/lib/runo` by default and nothing else on the machine needs to exist for it to work. The app package is the same build you get from `nix build .#runo`.

## Add it to a system

```nix
{
  inputs.runo.url = "github:HoppouAI/Runo";

  outputs = { self, nixpkgs, runo, ... }: {
    nixosConfigurations.mybox = nixpkgs.lib.nixosSystem {
      system = "x86_64-linux";
      modules = [ runo.nixosModules.default ./configuration.nix ];
    };
  };
}
```

```nix
services.runo.enable = true;
```

The module rides `main` once this lands; until then point the input at the nix branch. Run `nixos-rebuild test --flake .#mybox` to try it, switch when happy.

The web UI answers on `http://127.0.0.1:8787`. The first visit shows the setup screen where the models for your chosen quality download, a few GB, into the models directory. The engine starts with the service, the two come up and go down together.

## Engines

`engine` picks the build:

- `vulkan`, the default, Vulkan plus CPU, works on any GPU vendor
- `cuda`, adds NVIDIA, x86_64 only, the host needs its NVIDIA driver enabled
- `custom`, point `RUNO_CPP_ENGINE` at your own engine folder through the `environment` option

The engine is [runo.cpp](https://github.com/HoppouAI/runo.cpp), pulled in as a flake input.

The `cuda` engine builds for every card generation the toolkit supports, and that takes a long while. Name your own generation and it builds much faster:

```nix
services.runo = {
  engine = "cuda";
  cudaArchitectures = "120a-real";
};
```

## Options

- `host`, address the web server listens on, default `127.0.0.1`
- `port`, web port, default 8787
- `enginePort`, engine port, default 8084
- `cudaArchitectures`, the card generations the `cuda` engine is built for, every one by default
- `openFirewall`, opens the web port in the firewall, default off
- `dataDir`, `modelsDir`, `adaptersDir`, `assistModelsDir`, `whisperModelsDir`, where songs, caches and model files live, all under `/var/lib/runo` by default. Paths you set outside it are created and made writable for the service
- `environment`, extra environment variables, handy for the custom engine
- `package`, replace the app package outright
- `ytdlpPackage`, the yt-dlp that YouTube imports use, from nixpkgs unstable by default so it keeps up with YouTube
- `enginePackage`, replace the engine package, see below

The service runs as its own user, only the configured directories are writable, and engine and helpers spawn as children that get cleaned up on stop.

## Bring your own engine source

The engine builds from the runo.cpp commit pinned in `flake.lock`. To build from a fork, a mirror or a local checkout instead, point the input somewhere else from your own flake, nothing needs forking here:

```nix
inputs.runo.url = "github:HoppouAI/Runo";
inputs.runo.inputs.runo-cpp.url = "git+https://gitea.example.com/yourname/runo.cpp.git";
```

`enginePackage` swaps in a package you built some other way. Keep `engine` on `cuda` there if it is an NVIDIA build, it decides the GPU runtime libraries the service gets on `LD_LIBRARY_PATH`; `enginePackage` only swaps the binary. An engine package is one `bin/runo-server`, exactly what `nix build .#runo-cpp-cuda` produces.