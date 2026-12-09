import express from "express";
import {
  createSubmission,
  getAllSubmissions,
  getSubmissionById,
  reviewSubmission
} from "./db.js";

const app = express();

app.use(express.json());
app.use(express.static("public"));

const githubRepositoryUrlPattern = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/;
const invalidGithubUrlMessage = "Please enter a valid GitHub repository URL (https://github.com/owner/repo).";

function isValidGithubRepositoryUrl(value) {
  if (/\s/.test(value)) {
    return false;
  }

  const match = value.match(githubRepositoryUrlPattern);
  return Boolean(match && match[1] !== ".." && match[2] !== "..");
}

app.get("/api/submissions", (req, res) => {
  return res.status(200).json(getAllSubmissions());
});

app.post("/api/submissions", (req, res) => {
  const body = req.body ?? {};
  const { project_title, github_url, summary } = body;

  if (
    typeof project_title !== "string" ||
    typeof github_url !== "string" ||
    typeof summary !== "string"
  ) {
    return res.status(400).json({
      error: "Project title, GitHub URL, and summary must be provided as strings."
    });
  }

  const cleanProjectTitle = project_title.trim();
  const cleanGithubUrl = github_url.trim();
  const cleanSummary = summary.trim();

  if (!cleanProjectTitle || !cleanSummary) {
    return res.status(400).json({
      error: "Project title and summary are required."
    });
  }

  if (!isValidGithubRepositoryUrl(cleanGithubUrl)) {
    return res.status(400).json({ error: invalidGithubUrlMessage });
  }

  const submission = createSubmission({
    project_title: cleanProjectTitle,
    github_url: cleanGithubUrl,
    summary: cleanSummary
  });

  return res.status(201).json(submission);
});

app.patch("/api/submissions/:id/review", (req, res) => {
  const idValue = req.params.id;
  const id = Number.parseInt(idValue, 10);

  if (!/^\d+$/.test(idValue) || id <= 0) {
    return res.status(400).json({ error: "Invalid submission ID." });
  }

  getSubmissionById(id);

  const body = req.body ?? {};
  const rawStatus = body.status;
  const status = typeof rawStatus === "string" ? rawStatus.trim() : rawStatus;

  if (status !== "Approved" && status !== "Changes Requested") {
    return res.status(400).json({
      error: "Status must be Approved or Changes Requested."
    });
  }

  const rawFeedback = body.feedback;
  if (rawFeedback !== undefined && rawFeedback !== null && typeof rawFeedback !== "string") {
    return res.status(400).json({ error: "Feedback must be a string." });
  }

  const feedback = typeof rawFeedback === "string" ? rawFeedback.trim() : "";
  if (status === "Changes Requested" && !feedback) {
    return res.status(400).json({
      error: "Feedback is required when requesting changes."
    });
  }

  const submission = reviewSubmission(id, { status, feedback });
  return res.status(200).json(submission);
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }

  if (error?.statusCode === 400 || error?.statusCode === 404) {
    return res.status(error.statusCode).json({ error: error.message });
  }

  return res.status(500).json({ error: "Internal server error." });
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
