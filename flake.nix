{
  description = "Runo, local AI music studio, dev environment";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { self, nixpkgs }:
    let
      pnpmVersion = "10.33.0";
      pnpmHash = "sha256-v8wby60nmxOlFsRGp1s8WLaQS0XVehlRQRAV5Qt1GoA=";
      pnpmDepsHash = "sha256-Giew2xnM7PL6YPW5oinXD296K84NtL/l3byqLfcrNrM=";
      ffmpegHashes = {
        x86_64-linux = "sha256-v+io/FEVMEV7UoxI13tXN1J7UEo3l6m8SGauymnC3/o=";
        aarch64-linux = "sha256-dUpnhnIpi8aBVq3/WKpzhaWSwrMLHQrodQxFyRXEusA=";
      };
      acestepRev = "d9adbd50e657a44ae8d90eac744ab435d5991480";
      cudaArchitectures = "75-virtual;80-virtual;86-real;89-real;120-real";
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
      mkAcestep = { pkgs, cuda, engineSrc ? builtins.fetchGit {
          url = "git@github.com:HoppouAI/ace-step.cpp.git";
          rev = acestepRev;
          submodules = true;
        } }:
        let
          stdenv = if cuda then pkgs.cudaPackages.backendStdenv else pkgs.stdenv;
          cudaBuildInputs = with pkgs.cudaPackages; [ cuda_cccl cuda_cudart libcublas ];
        in
        stdenv.mkDerivation {
          pname = if cuda then "acestep-cuda" else "acestep";
          version = "2026-10-27";
          src = engineSrc;
          nativeBuildInputs = [ pkgs.cmake pkgs.ninja pkgs.patchelf pkgs.shaderc ]
            ++ nixpkgs.lib.optionals cuda [ pkgs.cudaPackages.cuda_nvcc pkgs.autoAddDriverRunpath ];
          buildInputs = [ pkgs.vulkan-headers pkgs.vulkan-loader ]
            ++ nixpkgs.lib.optionals cuda cudaBuildInputs;
          cmakeFlags = [
            "-DCMAKE_BUILD_TYPE=Release"
            "-DGGML_CPU_ALL_VARIANTS=ON"
            "-DGGML_VULKAN=ON"
            "-DGGML_BACKEND_DL=ON"
            "-DVulkan_GLSLC_EXECUTABLE=${nixpkgs.lib.getExe pkgs.shaderc}"
          ] ++ nixpkgs.lib.optionals cuda [
            "-DGGML_CUDA=ON"
            "-DCMAKE_CUDA_ARCHITECTURES=${cudaArchitectures}"
          ];
          installPhase = ''
            runHook preInstall
            mkdir -p $out/libexec/acestep
            cp -L ace-server neural-codec mp3-codec libggml*.so* $out/libexec/acestep/
            cd $out/libexec/acestep
            ln -sf libggml.so.0 libggml.so
            ln -sf libggml-base.so.0 libggml-base.so
            rpath="$out/libexec/acestep:${nixpkgs.lib.makeLibraryPath ([ pkgs.vulkan-loader stdenv.cc.cc.lib ] ++ nixpkgs.lib.optionals cuda cudaBuildInputs)}"
            for file in *; do
              patchelf --set-rpath "$rpath" "$file"
            done
            runHook postInstall
          '';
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
          acestep = nixpkgs.lib.makeOverridable mkAcestep { inherit pkgs; cuda = false; };
          runo = mkRuno pkgs;
        } // nixpkgs.lib.optionalAttrs (onCuda system) {
          acestep-cuda = nixpkgs.lib.makeOverridable mkAcestep { inherit pkgs; cuda = true; };
        });

      devShells = forAllSystems (system:
        let
          pkgs = pkgsFor system;
          nodejs = pkgs.nodejs_24;
          pnpm = mkPnpm pkgs;
          engine =
            if onCuda system then self.packages.${system}.acestep-cuda
            else if onLinux system then self.packages.${system}.acestep
            else null;
          engineEnv = nixpkgs.lib.optionalString (engine != null) ''
            export RUNO_ENGINE="${engine}/libexec/acestep"
            echo "engine from nix at $RUNO_ENGINE"
          '';
          llamaLibs = [ pkgs.stdenv.cc.cc.lib pkgs.vulkan-loader ]
            ++ nixpkgs.lib.optionals (onCuda system) [ pkgs.cudaPackages.cuda_cudart pkgs.cudaPackages.libcublas ];
          llamaEnv = nixpkgs.lib.optionalString (onLinux system) ''
            export LD_LIBRARY_PATH="${nixpkgs.lib.makeLibraryPath llamaLibs}:/run/opengl-driver/lib"
          '';
        in
        {
          default = pkgs.mkShell {
            packages = [ nodejs pnpm pkgs.ffmpeg ];
            shellHook = ''
              ${engineEnv}
              ${llamaEnv}
              echo "Runo dev shell, node ${nodejs.version}, pnpm ${pnpmVersion}"
              echo "pnpm install once, then pnpm dev"
            '';
          };
        });
    };
}
