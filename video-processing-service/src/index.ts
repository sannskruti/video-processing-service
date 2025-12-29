import express from "express";
import {
  setupDirectories,
  downloadRawVideo,
  convertVideo,
  uploadProcessedVideo,
  deleteRawVideo,
  deleteProcessedVideo,
} from "./storage";

const app = express();
app.use(express.json());

// Make sure local folders (./raw-videos, ./processed-videos) exist inside the container
setupDirectories();

app.post("/process-video", async (req, res) => {
  try {
    // 1) Decode the Pub/Sub message from GCS
    const pubsubMessage = req.body?.message?.data;
    if (!pubsubMessage) {
      console.error("No Pub/Sub message data");
      return res.status(400).send("Bad Request: no message data");
    }

    const messageJson = Buffer.from(pubsubMessage, "base64").toString();
    const event = JSON.parse(messageJson); // { bucket, name, ... }
    const { name } = event; // file name in the raw bucket

    console.log("Processing file:", name);

    // 2) Download from raw bucket to ./raw-videos/<name>
    await downloadRawVideo(name);

    // 3) Convert ./raw-videos/<name> → ./processed-videos/<name>
    await convertVideo(name, name);

    // 4) Upload ./processed-videos/<name> → processed GCS bucket
    await uploadProcessedVideo(name);

    // 5) Clean up local files
    await deleteRawVideo(name);
    await deleteProcessedVideo(name);

    console.log("Done processing", name);
    return res.status(200).send();
  } catch (err) {
    console.error("Handler /process-video failed:", err);
    return res.status(500).send();
  }
});

// Cloud Run expects port 8080
const port = process.env.PORT || 8080;

app.listen(port, () => {
  console.log(`Video processing service listening at http://localhost:${port}`);
});
