{
  description = "OpenSuno, local Suno alternative, dev environment";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { self, nixpkgs }:
    let
      pnpmVersion = "10.33.0";
      pnpmHash = "sha256-v8wby60nmxOlFsRGp1s8WLaQS0XVehlRQRAV5Qt1GoA=";
      acestepRev = "c9045e270c3145a288579fee4f298286e03aa881";
      acestepHash = "sha256-+a9Xxtbx5So7siwQJWOXKjV6yNbs88/C2wMUtbYBH80=";
      linuxSystems = [ "x86_64-linux" "aarch64-linux" ];
      systems = linuxSystems ++ [ "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
      onLinux = system: builtins.elem system linuxSystems;
      mkPnpm = pkgs:
        pkgs.stdenv.mkDerivation {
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
      mkAcestep = pkgs:
        pkgs.stdenv.mkDerivation {
          pname = "acestep";
          version = "2026-09-03";
          src = pkgs.fetchFromGitHub {
            owner = "ServeurpersoCom";
            repo = "acestep.cpp";
            rev = acestepRev;
            fetchSubmodules = true;
            hash = acestepHash;
          };
          nativeBuildInputs = [ pkgs.cmake pkgs.ninja pkgs.patchelf pkgs.shaderc ];
          buildInputs = [ pkgs.vulkan-headers pkgs.vulkan-loader ];
          cmakeFlags = [
            "-DCMAKE_BUILD_TYPE=Release"
            "-DGGML_CPU_ALL_VARIANTS=ON"
            "-DGGML_VULKAN=ON"
            "-DGGML_BACKEND_DL=ON"
            "-DVulkan_GLSLC_EXECUTABLE=${nixpkgs.lib.getExe pkgs.shaderc}"
          ];
          installPhase = ''
            runHook preInstall
            mkdir -p $out/libexec/acestep
            cp -L ace-server neural-codec mp3-codec libggml*.so* $out/libexec/acestep/
            cd $out/libexec/acestep
            ln -sf libggml.so.0 libggml.so
            ln -sf libggml-base.so.0 libggml-base.so
            rpath="$out/libexec/acestep:${nixpkgs.lib.makeLibraryPath [ pkgs.vulkan-loader pkgs.stdenv.cc.cc.lib ]}"
            for file in *; do
              patchelf --set-rpath "$rpath" "$file"
            done
            runHook postInstall
          '';
        };
    in
    {
      packages = forAllSystems (system:
        let pkgs = nixpkgs.legacyPackages.${system};
        in nixpkgs.lib.optionalAttrs (onLinux system) { acestep = mkAcestep pkgs; });

      devShells = forAllSystems (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          nodejs = pkgs.nodejs_24;
          pnpm = mkPnpm pkgs;
          engineEnv = nixpkgs.lib.optionalString (onLinux system) ''
            export OPENSUNO_ENGINE="${self.packages.${system}.acestep}/libexec/acestep"
            echo "engine from nix at $OPENSUNO_ENGINE"
          '';
        in
        {
          default = pkgs.mkShell {
            packages = [ nodejs pnpm pkgs.ffmpeg ];
            shellHook = ''
              ${engineEnv}
              echo "OpenSuno dev shell, node ${nodejs.version}, pnpm ${pnpmVersion}"
              echo "pnpm install once, then pnpm dev"
            '';
          };
        });
    };
}