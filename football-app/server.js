const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();

// Reverted to standard JSON limits (removed 10mb limit used for base64 images)
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(cors());
// Frontend Helper: Compress & Fix Smartphone Images
const sharp = require('sharp');

// ===================== Player Picture Upload (GitHub) =====================

async function uploadImageToGitHub(imageBuffer, githubFilePath, commitMessage) {
  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  if (!token || !owner || !repo) return { success: false, error: "Missing GitHub Env Vars" };

  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${githubFilePath}`;

  // Get existing SHA (needed to overwrite)
  let sha = "";
  try {
    const getRes = await fetch(apiUrl, {
      headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" }
    });
    if (getRes.ok) sha = (await getRes.json()).sha;
    else if (getRes.status !== 404) return { success: false, error: `Failed to get SHA (${getRes.status})` };
  } catch (e) {
    return { success: false, error: "Network error getting SHA" };
  }

  const body = { message: commitMessage, content: imageBuffer.toString("base64"), branch: "main" };
  if (sha) body.sha = sha;

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers: {
      Authorization: `token ${token}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (putRes.ok) return { success: true };
  const errText = await putRes.text();
  return { success: false, error: `GitHub rejected image push (${putRes.status}): ${errText}` };
}

// ===================== Normalize picture paths (run on demand) =====================
app.post("/normalize-picture-paths", async (req, res) => {
  try {
    const data = readAttributes();
    const token = process.env.GITHUB_TOKEN;
    const owner = process.env.GITHUB_OWNER;
    const repo = process.env.GITHUB_REPO;

    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/football-app/public/images`;
    const listRes = await fetch(apiUrl, {
      headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" }
    });
    if (!listRes.ok) {
      return res.status(500).json({ error: `Failed to list images dir (${listRes.status})` });
    }

    const imageFiles = (await listRes.json())
      .map(f => f.name)
      .filter(n => /\.(jpe?g|png)$/i.test(n));

    const rawBase = `https://raw.githubusercontent.com/${owner}/${repo}/main/football-app/public/images`;
    const details = [];
    let updated = 0;

    for (const player of data) {
      if (!player?.Contributor) continue;
      const name = player.Contributor.trim();

      const match = imageFiles.find(img =>
        img.replace(/\.(jpe?g|png)$/i, "").toLowerCase() === name.toLowerCase()
      );

      const isBase64 = player.picture && player.picture.startsWith("data:");
      const isHttp = player.picture && player.picture.startsWith("http");
      const needsFix = !player.picture || isBase64 || !isHttp;

      if (!needsFix) continue;

      if (match) {
        details.push(`${name}: ${isBase64 ? "base64" : (player.picture || "empty")} → raw URL`);
        player.picture = `${rawBase}/${match}`;
        updated++;
      } else if (isBase64) {
        try {
          const base64Data = player.picture.replace(/^data:image\/\w+;base64,/, "");
          const imageBuffer = Buffer.from(base64Data, "base64");
          const processedBuffer = await sharp(imageBuffer)
            .rotate()
            .resize({ width: 500, height: 500, fit: "cover", withoutEnlargement: true })
            .jpeg({ quality: 80, mozjpeg: true })
            .toBuffer();
          const uploadRes = await uploadImageToGitHub(
            processedBuffer,
            `football-app/public/images/${name}.jpeg`,
            `Auto-upload profile picture during normalization: ${name}`
          );
          if (uploadRes.success) {
            details.push(`${name}: base64 → uploaded to GitHub → raw URL`);
            player.picture = `${rawBase}/${name}.jpeg`;
            updated++;
          } else {
            details.push(`${name}: upload FAILED — ${uploadRes.error}`);
          }
        } catch (err) {
          details.push(`${name}: base64 decode failed — ${err.message}`);
        }
      } else {
        details.push(`${name}: no image on GitHub and no base64 — left as is`);
      }
    }

    if (updated > 0) {
      writeAttributes(data);
      const syncResult = await syncFileToGitHub(
        ATTR_PATH, "football-app/src/player_attributes.json",
        `Normalize picture paths (${updated} players)`
      );
      if (!syncResult.success) {
        return res.status(500).json({ error: "Updated locally but GitHub sync failed", githubError: syncResult.error });
      }
    }

    res.json({ message: `✅ Normalized ${updated} picture path(s)`, details });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================== Backfill picture paths =====================
app.post("/backfill-picture-paths", async (req, res) => {
  try {
    const data = readAttributes();
    const token = process.env.GITHUB_TOKEN;
    const owner = process.env.GITHUB_OWNER;
    const repo = process.env.GITHUB_REPO;

    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/football-app/public/images`;
    const listRes = await fetch(apiUrl, {
      headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" }
    });

    if (!listRes.ok) {
      return res.status(500).json({ error: `Failed to list images dir (${listRes.status})` });
    }

    const imageFiles = (await listRes.json())
      .map(f => f.name)
      .filter(n => /\.(jpe?g|png)$/i.test(n));

    let updated = 0;
    for (const player of data) {
      if (player.picture) continue;
      const match = imageFiles.find(img =>
        img.replace(/\.(jpe?g|png)$/i, "").toLowerCase() === (player.Contributor || "").trim().toLowerCase()
      );
      if (match) {
        player.picture = `/images/${match}`;
        updated++;
      }
    }

    if (updated > 0) {
      writeAttributes(data);
      const syncResult = await syncFileToGitHub(
        ATTR_PATH, "football-app/src/player_attributes.json", "Backfill picture paths"
      );
      if (!syncResult.success) {
        return res.status(500).json({ error: "Updated locally but GitHub sync failed", githubError: syncResult.error });
      }
    }

    res.json({ message: `✅ Backfilled ${updated} picture path(s)` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
const PREDICTED_LINEUPS_PATH = path.join(__dirname, "src", "predicted_lineups.json");

function readPredictedLineups() {
  if (!fs.existsSync(PREDICTED_LINEUPS_PATH)) return [];
  const content = fs.readFileSync(PREDICTED_LINEUPS_PATH, "utf8");
  return content.trim() ? JSON.parse(content) : [];
}

function writePredictedLineups(data) {
  const dir = path.dirname(PREDICTED_LINEUPS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(PREDICTED_LINEUPS_PATH, JSON.stringify(data, null, 2));
}

app.get("/predicted-lineups", (req, res) => {
  res.json(readPredictedLineups());
});

app.post("/predicted-lineups", async (req, res) => {
  try {
    const lineup = req.body;
    if (!lineup?.date) return res.status(400).json({ error: "Missing date" });

    const data = readPredictedLineups();
    const normDate = (lineup.date || "").trim();
    const normLoc = (lineup.location || "").trim();
    const normTime = (lineup.time || "").trim();

    const index = data.findIndex(
      (l) =>
        (l.date || "").trim() === normDate &&
        (l.location || "").trim() === normLoc &&
        (l.time || "").trim() === normTime
    );

    const record = { ...lineup, date: normDate, location: normLoc, time: normTime };
    if (index === -1) data.push(record);
    else data[index] = record;

    writePredictedLineups(data);
    const syncResult = await syncFileToGitHub(
      PREDICTED_LINEUPS_PATH,
      "football-app/src/predicted_lineups.json",
      `Update predicted lineup for ${normDate}`
    );

    if (syncResult.success) {
      res.json({ message: "✅ Predicted lineup saved & synced", index });
    } else {
      res.status(500).json({ error: "Saved locally but GitHub sync FAILED", githubError: syncResult.error });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.post("/upload-player-picture", async (req, res) => {
  try {
    const { name, image } = req.body;
    if (!name || !image) return res.status(400).json({ error: "Missing name or image" });

    const base64Data = image.replace(/^data:image\/\w+;base64,/, "");
    const imageBuffer = Buffer.from(base64Data, "base64");

    const processedBuffer = await sharp(imageBuffer)
      .rotate()
      .resize({ width: 500, height: 500, fit: "cover", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();

    const githubFilePath = `football-app/public/images/${name.trim()}.jpeg`;
    const syncResult = await uploadImageToGitHub(
      processedBuffer,
      githubFilePath,
      `Upload profile picture: ${name.trim()}`
    );

    if (syncResult.success) {
      res.json({ message: "✅ Picture uploaded to GitHub", picture: `/images/${name.trim()}.jpeg` });
    } else {
      res.status(500).json({ error: "Image upload failed", githubError: syncResult.error });
    }
  } catch (err) {
    console.error("❌ Picture upload error:", err);
    res.status(500).json({ error: "Failed to process picture", details: err.message });
  }
});

app.post("/process-image", async (req, res) => {
  try {
    const base64String = req.body.image;
    const base64Data = base64String.replace(/^data:image\/\w+;base64,/, "");
    const imageBuffer = Buffer.from(base64Data, 'base64');

    const processedBuffer = await sharp(imageBuffer)
      .rotate()
      .resize({ width: 800, withoutEnlargement: true })
      .jpeg({ quality: 70, mozjpeg: true })
      .toBuffer();

    const finalBase64 = `data:image/jpeg;base64,${processedBuffer.toString('base64')}`;

    res.json({ success: true, image: finalBase64 });
  } catch (err) {
    console.error("Backend Image Decode Error:", err);
    res.status(500).json({ error: "Failed to decode/process smartphone image" });
  }
});

// ===================== GitHub Sync Helper =====================
async function syncFileToGitHub(localFilePath, githubFilePath, commitMessage) {
  try {
    const token = process.env.GITHUB_TOKEN;
    const owner = process.env.GITHUB_OWNER;
    const repo = process.env.GITHUB_REPO;

    if (!token || !owner || !repo) return { success: false, error: "Missing GitHub Env Vars" };
    if (!fs.existsSync(localFilePath)) return { success: false, error: "Local file not found" };

    let contentString = fs.readFileSync(localFilePath, 'utf8');

    if (localFilePath.endsWith('.json')) {
      try {
        const parsed = JSON.parse(contentString);
        const recordCount = Array.isArray(parsed) ? parsed.length : Object.keys(parsed).length;
        console.log(`📦 [PUSH] Sending ${recordCount} records to GitHub: ${githubFilePath}`);

        if (Array.isArray(parsed) && parsed.length > 0) {
          console.log(`   First: ${parsed[0].Contributor || 'unnamed'}`);
          console.log(`   Last: ${parsed[parsed.length - 1].Contributor || 'unnamed'}`);
        }

        contentString = JSON.stringify(parsed, null, 2);
      } catch (e) {
        console.error("❌ Failed to parse/minify JSON:", e.message);
      }
    }

    const contentBuffer = Buffer.from(contentString, 'utf8');

    // ✨ Minify ONLY the big stats files — match_lineups & player_attributes stay readable
    const MINIFY_PATTERN = /^football_stats_\d{4}_\d{4}\.json$/;
    let finalString = contentString;
    if (contentBuffer.length > 950000 && MINIFY_PATTERN.test(path.basename(localFilePath))) {
      try {
        finalString = JSON.stringify(JSON.parse(contentString));
        console.log(`🗜️ File over 950KB — minified: ${contentBuffer.length} → ${Buffer.byteLength(finalString, 'utf8')} bytes`);
      } catch (e) {
        console.error('❌ Minify failed:', e.message);
      }
    }

    const outBuffer = Buffer.from(finalString, 'utf8');
    if (outBuffer.length > 25000000) return { success: false, error: `File too large even after minify: ${outBuffer.length} bytes` };

    const contentBase64 = outBuffer.toString("base64");
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${githubFilePath}`;

    let sha = "";
    try {
      const getRes = await fetch(apiUrl, {
        headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" }
      });
      if (getRes.ok) {
        sha = (await getRes.json()).sha;
      } else if (getRes.status !== 404) {
        return { success: false, error: `Failed to get SHA (${getRes.status})` };
      }
    } catch (e) {
      return { success: false, error: `Network error getting SHA` };
    }

    const body = { message: commitMessage, content: contentBase64, branch: "main" };
    if (sha) body.sha = sha;

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        Authorization: `token ${token}`,
        Accept: "application/vnd.github.v3+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (putRes.ok) {
      console.log(`✅ GitHub sync SUCCESS: ${githubFilePath}`);
      return { success: true };
    } else {
      const errText = await putRes.text();
      console.error(`❌ GitHub sync FAILED (${putRes.status}):`, errText);
      return { success: false, error: `GitHub rejected push (${putRes.status}): ${errText}` };
    }

  } catch (err) {
    return { success: false, error: `Critical error: ${err.message}` };
  }
}

async function pullLatestFromGitHub(githubFilePath, localFilePath) {
  try {
    const token = process.env.GITHUB_TOKEN;
    const owner = process.env.GITHUB_OWNER;
    const repo = process.env.GITHUB_REPO;

    if (!token || !owner || !repo) return;

    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${githubFilePath}`;

    const res = await fetch(apiUrl, {
      headers: {
        Authorization: `token ${token}`,
        Accept: "application/vnd.github.raw"
      },
      signal: AbortSignal.timeout(30000)  // ← 30s timeout, won't hang forever
    });

    if (res.ok) {
      const fileContent = await res.text();
      const dir = path.dirname(localFilePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      if (localFilePath.endsWith('.json')) {
        try { JSON.parse(fileContent); }
        catch (e) {
          console.error(`❌ ${githubFilePath} is not valid JSON — skipping`);
          return;
        }
      }

      fs.writeFileSync(localFilePath, fileContent);
      console.log(`✅ Downloaded: ${githubFilePath}`);
    } else {
      console.log(`⚠️ Could not fetch ${githubFilePath} (${res.status})`);
    }
  } catch (err) {
    console.error(`❌ Error pulling ${githubFilePath}:`, err.message);
  }
}

// ===================== Helpers =====================

function computeSymbol(goal, assist) {
  const g = parseInt(goal) || 0;
  const a = parseInt(assist) || 0;
  const ball = String.fromCodePoint(0x26bd);  // ⚽
  const shoe = String.fromCodePoint(0x1f45f); // 👟
  return ball.repeat(g) + shoe.repeat(a);
}

function computeGoalContribution(goal, assist) {
  return (parseInt(goal) || 0) + (parseInt(assist) || 0);
}

function computeSeason(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("/");
  const month = parseInt(parts[0]);
  const year  = parseInt(parts[2]);
  const startYear = month >= 8 ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
}

function computeGoal(leftFoot, rightFoot, head, other) {
  return (parseFloat(leftFoot) || 0)
       + (parseFloat(rightFoot) || 0)
       + (parseFloat(head) || 0)
       + (parseFloat(other) || 0);
}

function formatStat(raw) {
  const leftFoot  = raw["Left Foot"]       ?? raw.LeftFoot       ?? 0;
  const rightFoot = raw["Right Foot"]      ?? raw.RightFoot      ?? 0;
  const head      = raw.Head               ?? 0;
  const other     = raw["Other body parts"] ?? raw.OtherBodyParts ?? 0;
  const assist    = raw.Assist             ?? 0;
  const rating    = raw.Rating             ?? 0;

  const motm = raw["Man of the Match"] ?? raw.ManOfTheMatch ?? false;

  const cName = (raw.Contributor || "").trim().toLowerCase();
  const assistRecipient = cName === "ryan" ? "Darren" : cName === "darren" ? "Ryan" : "";
  const assistToCount = parseFloat(raw.AssistToCount ?? raw["Assist to count"] ?? raw.AssistTo ?? 0) || 0;
  const finalAssistTo = (assistRecipient && assistToCount > 0) ? assistRecipient : "";

  const goal = computeGoal(leftFoot, rightFoot, head, other);

  return {
    Date:              raw.Date,
    Contributor:       raw.Contributor,
    Symbol:            computeSymbol(goal, assist),
    Goal:              parseFloat(goal) || 0,
    Assist:            parseFloat(assist) || 0,
    Rating:            parseFloat(rating) || 0,
    Location:          raw.Location,
    Time:              raw.Time,
    "Goal Contribution": computeGoalContribution(goal, assist),
    source:            raw.source,
    "Left Foot":       parseFloat(leftFoot) || 0,
    "Right Foot":      parseFloat(rightFoot) || 0,
    Head:              parseFloat(head) || 0,
    "Other body parts": parseFloat(other) || 0,
    "Own Goal":        parseFloat(raw.OwnGoal ?? raw["Own Goal"] ?? 0) || 0,
    Season:            computeSeason(raw.Date),
    "Match result":    raw["Match result"] ?? raw.MatchResult ?? "",
    "Win/Loss?":       raw["Win/Loss?"]    ?? raw.WinLoss    ?? "",
    "Assist to":       finalAssistTo,
    "Assist to count": assistToCount,
    "Man of the Match": motm,
  };
}

// ===================== Season Resolution =====================

function getSeasonKey(dateStr) {
  if (!dateStr) return "2025_2026";
  const parts = dateStr.split("/");
  if (parts.length !== 3) return "2025_2026";
  const month = parseInt(parts[0]);
  const year = parseInt(parts[2]);
  if (isNaN(month) || isNaN(year)) return "2025_2026";

  // Football season starts in August
  const startYear = month >= 8 ? year : year - 1;

  // 2025-2026 AND 2026-2027 both use old files (covers Aug 2025 – Jul 2027)
  if (startYear <= 2026) return "2025_2026";

  // 2027-2028 onwards: separate files per season
  return `${startYear}_${startYear + 1}`;
}

function getAllSeasonKeys() {
  const keys = new Set(["2025_2026"]);
  const srcDir = path.join(__dirname, "src");
  if (fs.existsSync(srcDir)) {
    for (const f of fs.readdirSync(srcDir)) {
      const m = f.match(/^football_stats_(\d{4}_\d{4})\.json$/);
      if (m) keys.add(m[1]);
      const m2 = f.match(/^match_lineups_(\d{4}_\d{4})\.json$/);
      if (m2) keys.add(m2[1]);
    }
  }
  return [...keys].sort();
}

// ── Stats file paths ──
function getStatsPath(seasonKey) {
  return path.join(__dirname, "src", `football_stats_${seasonKey}.json`);
}
function getStatsGitHubPath(seasonKey) {
  return `football-app/src/football_stats_${seasonKey}.json`;
}

// ── Lineup file paths (2025_2026 uses old name "match_lineups.json") ──
function getLineupsPath(seasonKey) {
  if (seasonKey === "2025_2026") return path.join(__dirname, "src", "match_lineups.json");
  return path.join(__dirname, "src", `match_lineups_${seasonKey}.json`);
}
function getLineupsGitHubPath(seasonKey) {
  if (seasonKey === "2025_2026") return "football-app/src/match_lineups.json";
  return `football-app/src/match_lineups_${seasonKey}.json`;
}

// ===================== Stats file I/O (season-aware) =====================

function readStatsForSeason(seasonKey) {
  const p = getStatsPath(seasonKey);
  if (!fs.existsSync(p)) return [];
  const content = fs.readFileSync(p, "utf8");
  return content.trim() ? JSON.parse(content) : [];
}

function writeStatsForSeason(seasonKey, data) {
  const p = getStatsPath(seasonKey);
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
  console.log(`💾 [STATS] Saved ${data.length} records to football_stats_${seasonKey}.json`);
}

function readAllStats() {
  const all = [];
  for (const key of getAllSeasonKeys()) {
    all.push(...readStatsForSeason(key));
  }
  return all;
}

// Alias so old code that calls readStats() still works
function readStats() { return readAllStats(); }

// ===================== Lineups file I/O (season-aware) =====================

function readLineupsForSeason(seasonKey) {
  const p = getLineupsPath(seasonKey);
  if (!fs.existsSync(p)) return [];
  const content = fs.readFileSync(p, "utf8");
  return content.trim() ? JSON.parse(content) : [];
}

function writeLineupsForSeason(seasonKey, data) {
  const p = getLineupsPath(seasonKey);
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
  console.log(`💾 [LINEUPS] Saved ${data.length} records to ${path.basename(p)}`);
}

function readAllLineups() {
  const all = [];
  for (const key of getAllSeasonKeys()) {
    all.push(...readLineupsForSeason(key));
  }
  return all;
}

function readLineups() { return readAllLineups(); }

// ===================== Profile management =====================

const PROFILES_PATH = path.join(__dirname, "src", "contributor_profiles.json");

function readProfiles() {
  if (!fs.existsSync(PROFILES_PATH)) return {};
  const content = fs.readFileSync(PROFILES_PATH, "utf8");
  return content.trim() ? JSON.parse(content) : {};
}

function writeProfiles(profiles) {
  const dir = path.dirname(PROFILES_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(PROFILES_PATH, JSON.stringify(profiles, null, 2));
}

app.get("/contributor-profiles", (req, res) => {
  res.json(readProfiles());
});

app.post("/contributor-profile", async (req, res) => {
  const { name, profile } = req.body;
  if (!name) return res.status(400).json({ message: "Missing contributor name" });
  const profiles = readProfiles();
  profiles[name] = { ...profiles[name], ...profile };
  writeProfiles(profiles);

  await syncFileToGitHub(PROFILES_PATH, "football-app/src/contributor_profiles.json", `Update profile for ${name}`);

  res.json({ message: "Profile updated", updated: profiles[name] });
});

// ===================== Player Attributes (FIFA Cards) =====================

const ATTR_PATH = path.join(__dirname, "src", "player_attributes.json");

function readAttributes() {
  if (!fs.existsSync(ATTR_PATH)) {
    console.log(`⚠️ [READ] ${ATTR_PATH} does not exist locally. Returning empty array.`);
    return [];
  }
  const content = fs.readFileSync(ATTR_PATH, "utf8");
  const data = content.trim() ? JSON.parse(content) : [];
  console.log(`📖 [READ] Loaded ${data.length} players from local disk`);
  if (data.length > 0) {
    console.log(`   First player: ${data[0].Contributor || 'unnamed'}`);
    console.log(`   Last player: ${data[data.length - 1].Contributor || 'unnamed'}`);
  }
  return data;
}

function writeAttributes(data) {
  const dir = path.dirname(ATTR_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(ATTR_PATH, JSON.stringify(data, null, 2));
  console.log(`💾 [WRITE] Saved ${data.length} players to local disk`);
}

app.get("/player-attributes", (req, res) => {
  res.json(readAttributes());
});

app.get("/github-images", async (req, res) => {
  try {
    const apiUrl = `https://api.github.com/repos/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/contents/football-app/public/images`;
    const listRes = await fetch(apiUrl, {
      headers: { Authorization: `token ${process.env.GITHUB_TOKEN}`, Accept: "application/vnd.github.v3+json" }
    });
    if (!listRes.ok) return res.status(listRes.status).json({ error: `GitHub list failed (${listRes.status})` });
    const files = (await listRes.json())
      .filter(f => /\.(jpe?g|png)$/i.test(f.name))
      .map(f => ({ name: f.name.replace(/\.(jpe?g|png)$/i, ""), url: f.download_url }));
    res.json(files);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/player-attributes", async (req, res) => {
  console.log(`\n📥 [PLAYER-ATTRIBUTES] Request received! Contributor: ${req.body?.Contributor}`);
  try {
    const card = req.body;

    // ✨ Auto-upload base64 pictures to GitHub — keeps the JSON free of blobs
    if (card.picture && card.picture.startsWith("data:")) {
      try {
        const base64Data = card.picture.replace(/^data:image\/\w+;base64,/, "");
        const imageBuffer = Buffer.from(base64Data, "base64");
        const processedBuffer = await sharp(imageBuffer)
          .rotate()
          .resize({ width: 500, height: 500, fit: "cover", withoutEnlargement: true })
          .jpeg({ quality: 80, mozjpeg: true })
          .toBuffer();
        const uploadRes = await uploadImageToGitHub(
          processedBuffer,
          `football-app/public/images/${card.Contributor.trim()}.jpeg`,
          `Auto-upload profile picture: ${card.Contributor.trim()}`
        );
        if (uploadRes.success) {
          card.picture = `https://raw.githubusercontent.com/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/main/football-app/public/images/${card.Contributor.trim()}.jpeg`;
        }
      } catch (imgErr) {
        console.error("⚠️ Base64 picture auto-upload failed:", imgErr.message);
      }
    }

    if (!card || !card.Contributor) {
      return res.status(400).json({ error: "Missing Contributor" });
    }

    const data = readAttributes();
    console.log(`📊 [DEBUG] After reading, array has ${data.length} players`);

    const index = data.findIndex(a =>
      (a.Contributor || "").trim().toLowerCase() === card.Contributor.trim().toLowerCase()
    );

    if (index === -1) {
      data.push(card);
      console.log(`➕ [DEBUG] Added NEW player. Array now has ${data.length} players`);
    } else {
      data[index] = { ...data[index], ...card };
      console.log(`🔄 [DEBUG] Updated existing player at index ${index}`);
    }

    const hasPlayer = data.some(p => p.Contributor === card.Contributor);
    console.log(`✓ [DEBUG] Player ${card.Contributor} is in array: ${hasPlayer}`);

    writeAttributes(data);

    console.log(`📤 [DEBUG] About to push ${data.length} players to GitHub`);
    const syncResult = await syncFileToGitHub(ATTR_PATH, "football-app/src/player_attributes.json", `Update player card: ${card.Contributor}`);

    if (syncResult.success) {
      res.json({ message: "✅ Player card saved and synced to GitHub!", totalPlayers: data.length });
    } else {
      res.status(500).json({
        error: "Saved locally, but GitHub rejected it.",
        githubError: syncResult.error
      });
    }
  } catch (error) {
    console.error("❌ Error in player-attributes POST:", error);
    res.status(500).json({ error: "Failed to save player card", details: error.message });
  }
});

app.delete("/player-attributes/:name", async (req, res) => {
  const name = req.params.name;
  let data = readAttributes();
  const initialLength = data.length;
  data = data.filter((c) => c.Contributor !== name);

  if (data.length === initialLength) {
    return res.status(404).json({ error: "Player not found" });
  }

  writeAttributes(data);
  await syncFileToGitHub(ATTR_PATH, "football-app/src/player_attributes.json", `Delete player card: ${name}`);

  res.json({ message: "Player card deleted" });
});

// ===================== Match Lineups (season-aware) =====================

app.post("/match-lineups", async (req, res) => {
  try {
    const lineup = req.body;

    if (!lineup.date) return res.status(400).json({ error: "Missing date" });

    // ── Auto-detect which season file to write to ──
    const seasonKey = getSeasonKey(lineup.date);
    const data = readLineupsForSeason(seasonKey);

    const normDate = (lineup.date || "").trim();
    const normLoc  = (lineup.location || "").trim();
    const normTime = (lineup.time || "").trim();

    const index = data.findIndex(l =>
      (l.date || "").trim() === normDate &&
      (l.location || "").trim() === normLoc &&
      (l.time || "").trim() === normTime
    );

    const count = lineup.matchType === "7v7" ? 7 : 11;
const normalizedLineup = {
  date: normDate,
  location: normLoc,
  time: normTime,
  matchResult: (lineup.matchResult ?? "").trim(),
  matchType: lineup.matchType || "11v11",
  oneLessTeam:
    lineup.oneLessTeam === "A" || lineup.oneLessTeam === "B"
      ? lineup.oneLessTeam
      : "",
  teamA: {
    formation:
      lineup.teamA?.formation || (lineup.matchType === "7v7" ? "3-2-1" : "4-4-2"),
    players: lineup.teamA?.players || Array(count).fill(null),
    subs: lineup.teamA?.subs || Array(4).fill(null),
  },
  teamB: {
    formation:
      lineup.teamB?.formation || (lineup.matchType === "7v7" ? "3-2-1" : "4-4-2"),
    players: lineup.teamB?.players || Array(count).fill(null),
    subs: lineup.teamB?.subs || Array(4).fill(null),
  },
};

    if (index === -1) {
      data.push(normalizedLineup);
      console.log(`➕ Created NEW lineup for ${normDate} [season: ${seasonKey}]`);
    } else {
      data[index] = normalizedLineup;
      console.log(`🔄 UPDATED lineup for ${normDate} [season: ${seasonKey}]`);
    }

    writeLineupsForSeason(seasonKey, data);

    const syncResult = await syncFileToGitHub(
      getLineupsPath(seasonKey),
      getLineupsGitHubPath(seasonKey),
      `Update lineup for ${normDate} [${seasonKey}]`
    );

    if (syncResult.success) {
      res.json({
        message: "✅ Lineup saved AND synced to GitHub",
        index,
        isNew: index === -1,
        season: seasonKey
      });
    } else {
      console.error(`❌ GitHub sync failed for lineups: ${syncResult.error}`);
      res.status(500).json({
        error: "Saved locally but GitHub sync FAILED",
        githubError: syncResult.error,
        index,
        isNew: index === -1
      });
    }
  } catch (err) {
    console.error("❌ Lineup save error:", err);
    res.status(500).json({ error: "Failed to save lineup", details: err.message });
  }
});

app.get("/match-lineups", (req, res) => {
  const { season } = req.query;
  if (season) return res.json(readLineupsForSeason(season));
  res.json(readAllLineups());
});

// ===================== POST /add-stats-batch (season-aware) =====================

app.post("/add-stats-batch", async (req, res) => {
  const arr = req.body?.stats;
  if (!Array.isArray(arr) || arr.length === 0) {
    return res.status(400).json({ message: "❌ No stats provided" });
  }

  const formatted = arr.filter(s => s && s.Contributor).map(formatStat);
  if (formatted.length === 0) {
    return res.status(400).json({ message: "❌ No valid stats" });
  }

  // ── Group records by season ──
  const bySeason = {};
  for (const record of formatted) {
    const key = getSeasonKey(record.Date);
    if (!bySeason[key]) bySeason[key] = [];
    bySeason[key].push(record);
  }

  // ── Write each season's records to its own file ──
  const results = [];
  for (const [seasonKey, seasonRecords] of Object.entries(bySeason)) {
    const data = readStatsForSeason(seasonKey);
    const normDate = (d) => (d || "").trim();
    const remaining = data.filter(d =>
      !seasonRecords.some(f =>
        normDate(d.Date) === normDate(f.Date) &&
        (d.Contributor || "").trim().toLowerCase() === (f.Contributor || "").trim().toLowerCase() &&
        (d.Location || "").trim() === (f.Location || "").trim() &&
        (d.Time || "").trim() === (f.Time || "").trim()
      )
    );
    remaining.push(...seasonRecords);
    writeStatsForSeason(seasonKey, remaining);

    const syncResult = await syncFileToGitHub(
      getStatsPath(seasonKey),
      getStatsGitHubPath(seasonKey),
      `Batch upsert stats for ${seasonRecords.length} players [${seasonKey}]`
    );
    results.push({ season: seasonKey, count: seasonRecords.length, synced: syncResult.success });
    console.log(`📊 [STATS] ${seasonKey}: ${seasonRecords.length} records written (${syncResult.success ? "synced" : "sync FAILED"})`);
  }

  res.json({ message: `✅ ${formatted.length} stat records saved`, seasons: results });
});

// ===================== POST /add-stats (season-aware) =====================

app.post("/add-stats", async (req, res) => {
  const raw = req.body;

  if (!raw || !raw.Contributor) {
    return res.status(400).json({ message: "❌ Missing contributor" });
  }

  const newStat = formatStat(raw);
  const seasonKey = getSeasonKey(newStat.Date);
  const data = readStatsForSeason(seasonKey);
  data.push(newStat);
  writeStatsForSeason(seasonKey, data);

  await syncFileToGitHub(
    getStatsPath(seasonKey),
    getStatsGitHubPath(seasonKey),
    `Add stats for ${newStat.Contributor} [${seasonKey}]`
  );

  res.json({
    message: "✅ Stat added successfully",
    symbol: newStat.Symbol,
    season: newStat.Season,
    fileSeason: seasonKey,
    totalRecords: data.length,
  });
});

// ===================== GET /stats (season-aware) =====================

app.get("/stats", (req, res) => {
  const { season } = req.query;
  if (season) return res.json(readStatsForSeason(season));
  res.json(readAllStats());
});

// ===================== PUT /modify-stats/:index (season-aware) =====================

app.put("/modify-stats/:index", async (req, res) => {
  const allStats = readAllStats();
  const index = parseInt(req.params.index);

  if (index < 0 || index >= allStats.length) {
    return res.status(400).json({ message: "Invalid index" });
  }

  const target = allStats[index];
  const seasonKey = getSeasonKey(target.Date);
  const seasonData = readStatsForSeason(seasonKey);

  const seasonIdx = seasonData.findIndex(d =>
    d.Date === target.Date &&
    (d.Contributor || "").trim().toLowerCase() === (target.Contributor || "").trim().toLowerCase() &&
    (d.Location || "").trim() === (target.Location || "").trim()
  );

  if (seasonIdx === -1) {
    return res.status(400).json({ message: "Record not found in season file" });
  }

  const merged = { ...seasonData[seasonIdx], ...req.body };
  const updatedRecord = formatStat(merged);
  seasonData[seasonIdx] = updatedRecord;
  writeStatsForSeason(seasonKey, seasonData);

  await syncFileToGitHub(
    getStatsPath(seasonKey),
    getStatsGitHubPath(seasonKey),
    `Modify stats for ${updatedRecord.Contributor} [${seasonKey}]`
  );

  res.json({ message: "✅ Stat modified successfully", updated: updatedRecord, season: seasonKey });
});

// ===================== GET /stats-history =====================

app.get("/stats-history", (req, res) => {
  const data = readAllStats();
  res.json({
    contributors: [...new Set(data.map((d) => d.Contributor).filter(Boolean))],
    locations:    [...new Set(data.map((d) => d.Location).filter(Boolean))],
    times:        [...new Set(data.map((d) => d.Time).filter(Boolean))],
    sources:      [...new Set(data.map((d) => d.source).filter(Boolean))],
  });
});

// ===================== GET /seasons (discover available seasons) =====================

app.get("/seasons", (req, res) => {
  const keys = getAllSeasonKeys();
  const seasons = keys.map(key => ({
    key,
    label: key.replace("_", "-"),
    statsCount: readStatsForSeason(key).length,
    lineupCount: readLineupsForSeason(key).length,
  }));
  res.json(seasons);
});

// ===================== Static serving =====================
const buildPath = path.join(__dirname, "build");
if (fs.existsSync(buildPath)) {
  app.use(express.static(buildPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(buildPath, "index.html"));
  });
} else {
  console.log("ℹ️  Running in API-only mode (no frontend build folder found)");
}

// ===================== STARTUP =====================
// Start server IMMEDIATELY so Render can respond to health checks
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  // Sync data in background AFTER server is listening
  startupSync();
});

async function startupSync() {
  try {
    console.log("🔄 Server waking up... Pulling latest data from GitHub...");

    // Pull shared files
    await pullLatestFromGitHub("football-app/src/player_attributes.json", ATTR_PATH);
    await pullLatestFromGitHub("football-app/src/contributor_profiles.json", PROFILES_PATH);
    await pullLatestFromGitHub("football-app/src/predicted_lineups.json", PREDICTED_LINEUPS_PATH);
    // Pull all known season files
    const seasonKeys = getAllSeasonKeys();
    for (const key of seasonKeys) {
      await pullLatestFromGitHub(getStatsGitHubPath(key), getStatsPath(key));
      await pullLatestFromGitHub(getLineupsGitHubPath(key), getLineupsPath(key));
      console.log(`   📂 Season ${key}: stats + lineups synced`);
    }

    console.log(`✅ Data synced for ${seasonKeys.length} season(s)!`);
  } catch (err) {
    console.error("❌ Startup sync error (server still running):", err.message);
  }
}
