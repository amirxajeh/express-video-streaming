import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import ffmpeg from "fluent-ffmpeg";
import ffmpegPath from "ffmpeg-static";
import ffprobePath from "ffprobe-static";
import cors from "cors";

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath.path);

const app = express();
const PORT = 3000;

// Enable CORS (important if needed)
app.use(cors());

// Serve index.html
app.use(
  express.static(path.join(process.cwd(), "public"))
);

const upload = multer({ dest: "uploads/" });

app.post("/convert/dash", upload.single("video"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "No video uploaded" });
  }

  const inputPath = req.file.path;
  const videoId = Date.now().toString();
  const outputDir = path.join("videos", videoId);

  fs.mkdirSync(outputDir, { recursive: true });

  const outputManifest = path.join(outputDir, "manifest.mpd");

  ffmpeg(inputPath)
    .outputOptions([
      "-map 0:v",
      "-map 0:a",
      "-c:v libx264",
      "-c:a aac",
      "-bf 1",
      "-keyint_min 120",
      "-g 120",
      "-sc_threshold 0",
      "-f dash",
    ])
    .output(outputManifest)
    .on("start", (cmd) => {
      console.log("FFmpeg command:", cmd);
    })
    .on("progress", (progress) => {
      console.log(`Processing: ${progress.percent?.toFixed(2)}%`);
    })
    .on("end", () => {
      fs.unlinkSync(inputPath); // cleanup uploaded file
      res.json({
        message: "DASH conversion completed",
        videoId,
        manifest: `/videos/${videoId}/manifest.mpd`,
      });
    })
    .on("error", (err) => {
      console.error(err);
      res.status(500).json({ message: "Conversion failed" });
    })
    .run();
});

app.use(
  "/videos",
  express.static("videos", {
    setHeaders(res, filePath) {
      if (filePath.endsWith(".mpd")) {
        res.setHeader("Content-Type", "application/dash+xml");
      }
      if (filePath.endsWith(".m4s")) {
        res.setHeader("Content-Type", "video/iso.segment");
      }
    },
  })
);

app.use(
  express.static(path.join(process.cwd(), "public"))
);


app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
