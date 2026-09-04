{
  description = "OpenSuno, local Suno alternative, dev environment";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { self, nixpkgs }:
    let
      pnpmVersion = "10.33.0";
      pnpmHash = "sha256-v8wby60nmxOlFsRGp1s8WLaQS0XVehlRQRAV5Qt1GoA=";
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
    in
    {
      devShells = forAllSystems (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          nodejs = pkgs.nodejs_24;
          pnpm = pkgs.stdenv.mkDerivation {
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
              makeWrapper ${nodejs}/bin/node $out/bin/pnpm --add-flags "$out/lib/pnpm/bin/pnpm.cjs"
              runHook postInstall
            '';
          };
        in
        {
          default = pkgs.mkShell {
            packages = [ nodejs pnpm pkgs.ffmpeg ];
            shellHook = ''
              echo "OpenSuno dev shell, node ${nodejs.version}, pnpm ${pnpmVersion}"
              echo "pnpm install once, then pnpm dev"
            '';
          };
        });
    };
}