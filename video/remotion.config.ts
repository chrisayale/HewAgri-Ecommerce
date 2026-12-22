import { existsSync } from "node:fs";
import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
Config.setOverwriteOutput(true);
Config.setConcurrency(4);
// Pas de cache webpack sur disque (bundle léger, disque économisé).
Config.setCachingEnabled(false);

/*
 * Navigateur : par défaut Remotion télécharge « Chrome Headless Shell » (~230 Mo).
 * Si REMOTION_NAVIGATEUR est défini, ou si Microsoft Edge est installé (Windows),
 * on l'utilise à la place : aucun téléchargement.
 */
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const navigateur = process.env.REMOTION_NAVIGATEUR ?? (existsSync(edge) ? edge : null);
if (navigateur) Config.setBrowserExecutable(navigateur);
