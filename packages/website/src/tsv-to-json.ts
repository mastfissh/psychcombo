import * as fs from "fs";
import { linkify } from "shared";

const CONFIDENCE: Record<string, string> = {
  HC: "High confidence",
  MC: "Medium confidence",
  LC: "Low confidence",
};

// Reads a symmetric matrix: the header row starts with an empty cell, then
// every substance; each later row starts with a substance name. Both halves
// of the matrix are read, and they must agree.
function readMatrix(file: string, labels: Record<string, string>) {
  const rows = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => line.split("\t"));
  if (rows[0][0].trim() !== "") {
    throw new Error(`${file}: the header row must start with an empty cell`);
  }
  const header = rows[0].slice(1).map((s) => s.trim());
  const names = header.filter((name) => name !== "");
  const known = new Set(names.map(linkify));
  const ratings = new Map<string, string>();
  for (let i = 1; i < rows.length; i++) {
    const rowName = rows[i][0].trim();
    if (!rowName) break;
    if (!known.has(linkify(rowName))) {
      throw new Error(`${file}: row ${i + 1} (${rowName}) is not in the header row`);
    }
    for (let j = 1; j < rows[i].length; j++) {
      const colName = header[j - 1];
      const code = rows[i][j].trim();
      if (!colName || !code || linkify(rowName) === linkify(colName)) continue;
      if (!(code in labels)) {
        throw new Error(`${file}: "${code}" is not a valid code for ${rowName} + ${colName}`);
      }
      const key = [linkify(rowName), linkify(colName)].sort().join("_");
      const existing = ratings.get(key);
      if (existing && existing !== code) {
        throw new Error(`${file}: ${rowName} + ${colName} is rated both ${existing} and ${code}`);
      }
      ratings.set(key, code);
    }
  }
  const lists: Record<string, [string, string][]> = {};
  for (let a = 0; a < names.length; a++) {
    for (let b = a + 1; b < names.length; b++) {
      const code = ratings.get([linkify(names[a]), linkify(names[b])].sort().join("_"));
      if (code) (lists[labels[code]] ??= []).push([names[a], names[b]]);
    }
  }
  return lists;
}

function main() {
  const file = "./public/risks.json";
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const riskLabels = Object.fromEntries(data.risk_levels.map((l: string) => [l, l]));
  const risk = readMatrix("./tsv/risks-full.tsv", riskLabels);
  const confidence = readMatrix("./tsv/conf-full.tsv", CONFIDENCE);
  for (const level of data.risk_levels) data[level] = risk[level] ?? [];
  for (const level of data.conf_levels) data[level] = confidence[level] ?? [];
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  console.log(`Wrote the risk and confidence ratings in ${file}`);
}

main();
