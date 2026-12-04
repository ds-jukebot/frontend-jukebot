import { DATA_PATH } from "@/config/constants";
import { runLegacyMigration } from "@/utils/legacy-migration";

function parseArgs(argv: string[]) {
  let sourceDir = DATA_PATH;
  let targetDir = DATA_PATH;
  let dryRun = false;
  let keepJson = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--source" && argv[i + 1]) {
      sourceDir = argv[++i];
    } else if (arg === "--target" && argv[i + 1]) {
      targetDir = argv[++i];
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--keep-json") {
      keepJson = true;
    }
  }

  return { sourceDir, targetDir, dryRun, keepJson };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log("=== Migration Jukebot Legacy -> SQLite ===");
  console.log(`Source : ${opts.sourceDir}`);
  console.log(`Cible  : ${opts.targetDir}`);
  console.log(`Mode   : ${opts.dryRun ? "SIMULATION (--dry-run)" : "ÉCRITURE"}`);

  const report = await runLegacyMigration({
    sourceDir: opts.sourceDir,
    targetDir: opts.targetDir,
    dryRun: opts.dryRun,
    keepJson: opts.keepJson,
  });

  console.log("\n=== Résumé de la migration ===");
  console.table([
    {
      "Serveurs scannés": report.guildsScanned,
      "Pistes importées": report.tracksImported,
      "Déjà existantes (ignorées)": report.tracksSkipped,
      "Fichiers .opus copiés": report.opusCopied,
      "Fichiers .opus manquants": report.opusMissing,
      "Sauvegardes .bak créées": report.renamedBackups,
    },
  ]);
}

void main().catch((err) => {
  console.error("Erreur fatale lors de la migration :", err);
  process.exit(1);
});
