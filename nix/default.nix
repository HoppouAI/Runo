{ self }:

{ config, lib, pkgs, ... }:

let
  cfg = config.services.runo;
  system = pkgs.stdenv.hostPlatform.system;
  cudaEngine =
    if cfg.cudaArchitectures == null then self.packages.${system}.runo-cpp-cuda
    else self.packages.${system}.runo-cpp-cuda.override { inherit (cfg) cudaArchitectures; };
  chosenEngine =
    if cfg.enginePackage != null then cfg.enginePackage
    else if cfg.engine == "vulkan" then self.packages.${system}.runo-cpp
    else if cfg.engine == "cuda" then cudaEngine
    else null;
  stateRoot = "/var/lib/runo";
  extraWriteDirs = builtins.filter (p: !lib.hasPrefix stateRoot p) [ cfg.dataDir cfg.modelsDir cfg.adaptersDir cfg.assistModelsDir cfg.whisperModelsDir ];
  gpuLibs = [ pkgs.stdenv.cc.cc.lib pkgs.vulkan-loader ] ++ lib.optionals (cfg.engine == "cuda") [ pkgs.cudaPackages.cuda_cudart pkgs.cudaPackages.libcublas ];
  engineEnv = lib.optionalAttrs (chosenEngine != null) { RUNO_CPP_ENGINE = "${chosenEngine}/bin"; };
in
{
  options.services.runo = {
    enable = lib.mkEnableOption "Runo, a local AI music studio that runs on your own GPU";

    package = lib.mkPackageOption self.packages.${system} "runo" { };

    engine = lib.mkOption {
      type = lib.types.enum [ "vulkan" "cuda" "custom" ];
      default = "vulkan";
      description = ''
        runo.cpp build that serves generation on the engine port.
        vulkan brings Vulkan and CPU for any GPU vendor, cuda adds NVIDIA support and only
        exists on x86_64. custom points RUNO_CPP_ENGINE at your own folder through the
        environment option.
      '';
    };

    cudaArchitectures = lib.mkOption {
      type = lib.types.nullOr lib.types.str;
      default = null;
      example = "120a-real";
      description = ''
        CMAKE_CUDA_ARCHITECTURES list the cuda engine is built for. Unset builds every
        card generation the toolkit supports, which takes a long while. Naming just
        your own generation builds much faster.
      '';
    };

    ytdlpPackage = lib.mkPackageOption self.packages.${system} "yt-dlp" {
      extraDescription = "Downloads the audio for YouTube imports. Comes from nixpkgs unstable so it keeps up with YouTube.";
    };

    enginePackage = lib.mkOption {
      type = lib.types.nullOr lib.types.package;
      default = null;
      description = ''
        Engine package overriding the engine choice, built outside the flake.
        The layout must ship bin/runo-server. The engine option still decides
        the GPU runtime libraries on LD_LIBRARY_PATH.
      '';
    };

    host = lib.mkOption {
      type = lib.types.str;
      default = "127.0.0.1";
      description = "Address the web server listens on";
    };

    port = lib.mkOption {
      type = lib.types.port;
      default = 8787;
      description = "Port the web server listens on";
    };

    enginePort = lib.mkOption {
      type = lib.types.port;
      default = 8084;
      description = "Local port runo-server, the engine, speaks on";
    };

    dataDir = lib.mkOption {
      type = lib.types.str;
      default = "/var/lib/runo/data";
      description = "Directory holding the database, songs, uploads, caches and logs";
    };

    modelsDir = lib.mkOption {
      type = lib.types.str;
      default = "/var/lib/runo/models";
      description = "Directory for the GGUF model files, downloaded from the setup screen";
    };

    adaptersDir = lib.mkOption {
      type = lib.types.str;
      default = "/var/lib/runo/adapters";
      description = "Directory for engine adapters";
    };

    assistModelsDir = lib.mkOption {
      type = lib.types.str;
      default = "/var/lib/runo/models/assist";
      description = "Directory for the writing helper models, downloaded from the setup screen";
    };

    whisperModelsDir = lib.mkOption {
      type = lib.types.str;
      default = "/var/lib/runo/models/whisper";
      description = "Directory for the transcription models and the voice detector, downloaded from the setup screen";
    };

    openFirewall = lib.mkOption {
      type = lib.types.bool;
      default = false;
      description = "Open the web server port in the firewall";
    };

    environment = lib.mkOption {
      type = lib.types.attrsOf lib.types.str;
      default = { };
      description = "Extra environment set on the service";
    };
  };

  config = lib.mkIf cfg.enable {
    assertions = [
      {
        assertion = (cfg.engine != "cuda") || (builtins.elem system [ "x86_64-linux" ] && self.packages.${system} ? runo-cpp-cuda);
        message = "The cuda engine build is x86_64 linux only, choose the vulkan or custom engine";
      }
      {
        assertion = (cfg.engine != "vulkan") || self.packages.${system} ? runo-cpp;
        message = "The vulkan engine build exists on linux only, choose the custom engine";
      }
      {
        assertion = (cfg.engine != "custom") || cfg.environment ? RUNO_CPP_ENGINE;
        message = "The custom engine needs RUNO_CPP_ENGINE set through the environment option";
      }
    ];

    users.users.runo = {
      isSystemUser = true;
      group = "runo";
      home = stateRoot;
    };
    users.groups.runo = { };

    networking.firewall.allowedTCPPorts = lib.mkIf cfg.openFirewall [ cfg.port ];

    systemd.services.runo = {
      description = "Runo music generation";
      wantedBy = [ "multi-user.target" ];
      wants = [ "network-online.target" ];
      after = [ "network-online.target" ];

      environment = {
        RUNO_PORT = toString cfg.port;
        RUNO_HOST = cfg.host;
        RUNO_BIN = "${stateRoot}/bin";
        RUNO_DATA = cfg.dataDir;
        RUNO_MODELS = cfg.modelsDir;
        RUNO_ASSIST_MODELS = cfg.assistModelsDir;
        RUNO_WHISPER_MODELS = cfg.whisperModelsDir;
        RUNO_ADAPTERS = cfg.adaptersDir;
        RUNO_YTDLP = "${cfg.ytdlpPackage}/bin";
        RUNO_CPP_PORT = toString cfg.enginePort;
        LD_LIBRARY_PATH = "${lib.makeLibraryPath gpuLibs}:/run/opengl-driver/lib";
      } // engineEnv // cfg.environment;

      serviceConfig = {
        Type = "simple";
        User = "runo";
        Group = "runo";
        StateDirectory = "runo";
        WorkingDirectory = "${cfg.package}/lib/runo/apps/server";
        ExecStart = "${lib.getExe cfg.package}";
        Restart = "on-failure";
        RestartSec = "5s";
        KillMode = "mixed";
        TimeoutStopSec = 45;

        NoNewPrivileges = true;
        PrivateTmp = true;
        ProtectHome = "read-only";
        ProtectSystem = "strict";
        ReadWritePaths = [ stateRoot ] ++ extraWriteDirs;
        CapabilityBoundingSet = [ ];
        LockPersonality = true;
        ProtectClock = true;
        ProtectControlGroups = true;
        ProtectHostname = true;
        ProtectKernelLogs = true;
        ProtectKernelModules = true;
        ProtectKernelTunables = true;
        RestrictAddressFamilies = [ "AF_UNIX" "AF_INET" "AF_INET6" ];
        RestrictNamespaces = true;
        RestrictRealtime = true;
        SystemCallArchitectures = "native";
        SystemCallFilter = [ "@system-service" ];
        UMask = "0027";
      };

      # setup looks for uv at bin/uv/uv before it downloads one, the release build would not run here
      preStart = lib.optionalString (builtins.length extraWriteDirs > 0) ''
        mkdir -p ${lib.concatMapStringsSep " " lib.escapeShellArg extraWriteDirs}
      '' + ''
        mkdir -p ${stateRoot}/bin/uv
        rm -f ${stateRoot}/bin/uv/*.tar.gz
        ln -sfn ${lib.getExe pkgs.uv} ${stateRoot}/bin/uv/uv
      '';
    };
  };
}
