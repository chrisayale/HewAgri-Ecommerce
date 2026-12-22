// Vérifie que la vidéo rendue dure au plus 120 s (code de sortie 1 sinon).
import { execFileSync } from "node:child_process";

const fichier = process.argv[2] ?? "out/hewagri-ai.mp4";
const MAX = 120;
const sortie = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height,r_frame_rate", "-of", "json", fichier]).toString();
const info = JSON.parse(sortie);
const duree = Number(info.format.duration);
const video = info.streams.find((s) => s.codec_type === "video");
const audio = info.streams.some((s) => s.codec_type === "audio");
console.log(`${fichier} : ${duree.toFixed(2)} s · ${video.width}×${video.height} · ${video.r_frame_rate} i/s · audio : ${audio ? "oui" : "non"}`);
if (!(duree > 0 && duree <= MAX)) {
  console.error(`ÉCHEC : durée ${duree.toFixed(2)} s > ${MAX} s`);
  process.exit(1);
}
console.log(`OK : durée ≤ ${MAX} s`);
