{
  description = "Runo, local AI music studio, dev environment";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";
  # yt-dlp has to keep up with youtube, the stable one goes stale
  inputs.nixpkgs-unstable.url = "github:NixOS/nixpkgs/nixos-unstable";
  inputs.runo-cpp = {
    url = "github:HoppouAI/runo.cpp/feat/nix";
    inputs.nixpkgs.follows = "nixpkgs";
  };

  outputs = { self, nixpkgs, nixpkgs-unstable, runo-cpp }:
    let
      pnpmVersion = "10.33.0";
      pnpmHash = "sha256-v8wby60nmxOlFsRGp1s8WLaQS0XVehlRQRAV5Qt1GoA=";
      pnpmDepsHash = "sha256-X0H1Gz8y3ra/HiLjiDopVleE1UKnjqwnWWknk2S/iG8=";
      ffmpegHashes = {
        x86_64-linux = "sha256-v+io/FEVMEV7UoxI13tXN1J7UEo3l6m8SGauymnC3/o=";
        aarch64-linux = "sha256-dUpnhnIpi8aBVq3/WKpzhaWSwrMLHQrodQxFyRXEusA=";
      };
      linuxSystems = [ "x86_64-linux" "aarch64-linux" ];
      cudaSystems = [ "x86_64-linux" ];
      systems = linuxSystems ++ [ "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
      onLinux = system: builtins.elem system linuxSystems;
      onCuda = system: builtins.elem system cudaSystems;
      pkgsFor = system:
        import nixpkgs {
          inherit system;
          config.allowUnfree = true;
        };
      mkPnpm = pkgs:
        let
          pnpmDrv = pkgs.stdenv.mkDerivation {
          pname = "pnpm";
          version = pnpmVersion;
          src = pkgs.fetchurl {
            url = "https://registry.npmjs.org/pnpm/-/pnpm-${pnpmVersion}.tgz";
            hash = pnpmHash;
          };
          nativeBuildInputs = [ pkgs.makeWrapper ];
          dontConfigure = true;
          dontBuild = true;
          dontFixup = true;
          installPhase = ''
            runHook preInstall
            mkdir -p $out/lib/pnpm $out/bin
            cp -r . $out/lib/pnpm/
            makeWrapper ${pkgs.nodejs_24}/bin/node $out/bin/pnpm --add-flags "$out/lib/pnpm/bin/pnpm.cjs"
            runHook postInstall
          '';
        };
        in
        pnpmDrv // {
          # fetchPnpmDeps reads nodejs-slim off the pnpm package
          nodejs-slim = pkgs.nodejs-slim;
        };
      mkRuno = pkgs:
        let
          nodejs = pkgs.nodejs_24;
          pnpm = mkPnpm pkgs;
          ffmpegGz = pkgs.fetchurl {
            url = "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-linux-${if pkgs.stdenv.hostPlatform.isAarch64 then "arm64" else "x64"}.gz";
            hash = ffmpegHashes.${pkgs.stdenv.hostPlatform.system};
          };
          pnpmDeps = pkgs.fetchPnpmDeps {
            pname = "runo";
            version = "0.1.0";
            src = ./.;
            inherit pnpm;
            fetcherVersion = 4;
            hash = pnpmDepsHash;
          };
        in
        pkgs.stdenv.mkDerivation {
          pname = "runo";
          version = "0.1.0";
          src = ./.;
          nativeBuildInputs = [ nodejs pnpm pkgs.pnpmConfigHook ];
          pnpmDeps = pnpmDeps;
          buildPhase = ''
            runHook preBuild
            pnpm --filter @runo/web build
            runHook postBuild
          '';
          installPhase = ''
            runHook preInstall
            mkdir -p $out/lib/runo/apps/web $out/bin
            cp -a node_modules package.json pnpm-workspace.yaml tsconfig.base.json $out/lib/runo/
            cp -a apps/server $out/lib/runo/apps/server
            cp -a packages $out/lib/runo/packages
            cp -a apps/web/dist $out/lib/runo/apps/web/dist
            find $out/lib/runo -name .modules.yaml -delete
            find $out/lib/runo -name .pnpm-workspace-state-v1.json -delete
            zcat ${ffmpegGz} > $out/lib/runo/apps/server/node_modules/ffmpeg-static/ffmpeg
            chmod +x $out/lib/runo/apps/server/node_modules/ffmpeg-static/ffmpeg
            cat > $out/bin/runo <<EOF
            #!${pkgs.bash}/bin/bash -e
            pkgRoot=$out/lib/runo/apps/server
            node=${nodejs}/bin/node
            EOF
            cat >> $out/bin/runo <<"EOF"
            state="''${XDG_STATE_HOME:-''$HOME/.local/state}/runo"
            export RUNO_DATA="''${RUNO_DATA:-$state/data}"
            export RUNO_BIN="''${RUNO_BIN:-$state/bin}"
            export RUNO_MODELS="''${RUNO_MODELS:-$state/models}"
            export RUNO_ADAPTERS="''${RUNO_ADAPTERS:-$state/adapters}"
            export RUNO_ASSIST_MODELS="''${RUNO_ASSIST_MODELS:-$state/models-llama-cpp}"
            export RUNO_WHISPER_MODELS="''${RUNO_WHISPER_MODELS:-$state/models-whisper}"
            cd "$pkgRoot"
            exec "$node" --import tsx --no-warnings=ExperimentalWarning src/index.ts "$@"
            EOF
            chmod +x $out/bin/runo
            runHook postInstall
          '';
          meta = {
            description = "Runo, a local AI music studio that runs on your own GPU";
            mainProgram = "runo";
            platforms = [ "x86_64-linux" "aarch64-linux" ];
          };
        };
    in
    {
      nixosModules.default = import ./nix/default.nix { inherit self; };

      packages = forAllSystems (system:
        let pkgs = pkgsFor system; in
        nixpkgs.lib.optionalAttrs (onLinux system) {
          runo = mkRuno pkgs;
          runo-cpp = runo-cpp.packages.${system}.runo-cpp;
          yt-dlp = nixpkgs-unstable.legacyPackages.${system}.yt-dlp;
        } // nixpkgs.lib.optionalAttrs (onCuda system) {
          runo-cpp-cuda = runo-cpp.packages.${system}.runo-cpp-cuda;
        });

      devShells = forAllSystems (system:
        let
          pkgs = pkgsFor system;
          nodejs = pkgs.nodejs_24;
          pnpm = mkPnpm pkgs;
          llamaLibs = [ pkgs.stdenv.cc.cc.lib pkgs.vulkan-loader ]
            ++ nixpkgs.lib.optionals (onCuda system) [ pkgs.cudaPackages.cuda_cudart pkgs.cudaPackages.libcublas ];
          llamaEnv = nixpkgs.lib.optionalString (onLinux system) ''
            export LD_LIBRARY_PATH="${nixpkgs.lib.makeLibraryPath llamaLibs}:/run/opengl-driver/lib"
          '';
          # an engine folder already in RUNO_CPP_ENGINE wins, so your own build can stand in
          mkShell = engine: pkgs.mkShell {
            packages = [ nodejs pnpm pkgs.ffmpeg ];
            shellHook = ''
              ${nixpkgs.lib.optionalString (engine != null) ''
                export RUNO_CPP_ENGINE="''${RUNO_CPP_ENGINE:-${engine}/bin}"
                echo "engine from $RUNO_CPP_ENGINE"
              ''}
              ${llamaEnv}
              ${nixpkgs.lib.optionalString (onLinux system) ''
                export RUNO_YTDLP="''${RUNO_YTDLP:-${self.packages.${system}.yt-dlp}/bin}"
              ''}
              echo "Runo dev shell, node ${nodejs.version}, pnpm ${pnpmVersion}"
              echo "pnpm install once, then pnpm dev"
            '';
          };
        in
        {
          default = mkShell (if onLinux system then self.packages.${system}.runo-cpp else null);
        } // nixpkgs.lib.optionalAttrs (onCuda system) {
          cuda = mkShell self.packages.${system}.runo-cpp-cuda;
        });
    };
}
