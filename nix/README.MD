# Runo on NixOS

The flake ships a service module that runs Runo headless as a systemd service, with the app, the engine and the sandbox wired for you. State lands under `/var/lib/runo` by default and nothing else on the machine needs to exist for it to work. The app package is the same build you get from `nix build .#runo`.

## Add it to a system

```nix
{
  inputs.runo.url = "github:HoppouAI/OpenSuno";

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

- `cpu`, the default, Vulkan plus CPU variants, works on any GPU vendor
- `cuda`, adds NVIDIA, x86_64 only, the host needs its NVIDIA driver enabled
- `custom`, point `RUNO_ENGINE` at your own engine folder through the `environment` option

## Options

- `host`, address the web server listens on, default `127.0.0.1`
- `port`, web port, default 8787
- `enginePort`, engine port, default 8085
- `openFirewall`, opens the web port in the firewall, default off
- `dataDir`, `modelsDir`, `adaptersDir`, `assistModelsDir`, `whisperModelsDir`, where songs, caches and model files live, all under `/var/lib/runo` by default. Paths you set outside it are created and made writable for the service
- `environment`, extra environment variables, handy for the custom engine
- `package`, replace the app package outright
- `enginePackage`, replace the engine package, see below

The service runs as its own user, only the configured directories are writable, and engine and helpers spawn as children that get cleaned up on stop.

## Bring your own engine source

The engine packages build from the upstream snapshot pinned in `flake.nix`. Both are overridable, so a private mirror or a local checkout works without forking anything. Example with the CUDA engine from a mirror:

```nix
services.runo.enginePackage = runo.packages.x86_64-linux.acestep-cuda.override {
  engineSrc = builtins.fetchGit {
    url = "https://gitea.example.com/puzzelpunk/ace-step.cpp.git";
    rev = "the commit hash the flake pins";
    submodules = true;
  };
};
```

Keep `engine` on `cuda` there, it decides the GPU runtime libraries the service gets on `LD_LIBRARY_PATH`; `enginePackage` only swaps the binaries. An engine folder is one `ace-server` binary next to `neural-codec`, `mp3-codec` and the `libggml` shared libraries, exactly what `nix build .#acestep-cuda` produces.