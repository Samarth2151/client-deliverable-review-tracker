import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = path.join(projectDirectory, "data");

fs.mkdirSync(dataDirectory, { recursive: true });

const db = new Database(path.join(dataDirectory, "deliverables.db"));

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_title TEXT NOT NULL,
    github_url TEXT NOT NULL,
    summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    feedback TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

const insertSeedSubmission = db.prepare(`
  INSERT INTO submissions (project_title, github_url, summary, status, feedback)
  VALUES (?, ?, ?, ?, ?)
`);

const seedSubmissions = db.transaction(() => {
  const { count } = db.prepare("SELECT COUNT(*) AS count FROM submissions").get();

  if (count !== 0) {
    return;
  }

  const demoSubmissions = [
    {
      project_title: "Northstar Client Portal",
      github_url: "https://github.com/example/northstar-client-portal",
      summary: "A responsive client portal with project milestones, file sharing, and account settings.",
      status: "Pending",
      feedback: ""
    },
    {
      project_title: "Harbor Analytics Dashboard",
      github_url: "https://github.com/example/harbor-analytics-dashboard",
      summary: "An analytics dashboard with date filters, exportable reports, and accessible charts.",
      status: "Approved",
      feedback: "Approved. The reporting flow and responsive layout meet the project brief."
    },
    {
      project_title: "Sprout Subscription Checkout",
      github_url: "https://github.com/example/sprout-subscription-checkout",
      summary: "A subscription checkout flow with plan selection, billing details, and confirmation.",
      status: "Changes Requested",
      feedback: "Please add inline validation for billing fields and show the selected plan on the confirmation screen."
    }
  ];

  for (const submission of demoSubmissions) {
    insertSeedSubmission.run(
      submission.project_title,
      submission.github_url,
      submission.summary,
      submission.status,
      submission.feedback
    );
  }
});

seedSubmissions();

function createInputError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function requireTrimmedString(value, fieldName) {
  if (typeof value !== "string") {
    throw createInputError(`${fieldName} must be a string.`);
  }

  const trimmedValue = value.trim();
  if (!trimmedValue) {
    throw createInputError(`${fieldName} is required.`);
  }

  return trimmedValue;
}

function requireObject(value, objectName) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw createInputError(`${objectName} must be an object.`);
  }

  return value;
}

function requireSubmissionId(id) {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw createInputError("A valid submission ID is required.");
  }
}

export function getAllSubmissions() {
  return db.prepare(`
    SELECT id, project_title, github_url, summary, status, feedback, created_at, updated_at
    FROM submissions
    ORDER BY id DESC
  `).all();
}

export function getSubmissionById(id) {
  requireSubmissionId(id);

  const submission = db.prepare(`
    SELECT id, project_title, github_url, summary, status, feedback, created_at, updated_at
    FROM submissions
    WHERE id = ?
  `).get(id);

  if (!submission) {
    throw createInputError("Submission not found.", 404);
  }

  return submission;
}

export function createSubmission(input = {}) {
  const { project_title, github_url, summary } = requireObject(input, "Submission");
  const cleanProjectTitle = requireTrimmedString(project_title, "Project title");
  const cleanGithubUrl = requireTrimmedString(github_url, "GitHub URL");
  const cleanSummary = requireTrimmedString(summary, "Summary");

  let parsedGithubUrl;
  try {
    parsedGithubUrl = new URL(cleanGithubUrl);
  } catch {
    throw createInputError("GitHub URL must be a valid URL.");
  }

  if (parsedGithubUrl.protocol !== "https:" || parsedGithubUrl.hostname !== "github.com") {
    throw createInputError("GitHub URL must use https://github.com.");
  }

  const result = db.prepare(`
    INSERT INTO submissions (project_title, github_url, summary)
    VALUES (?, ?, ?)
  `).run(cleanProjectTitle, cleanGithubUrl, cleanSummary);

  return getSubmissionById(Number(result.lastInsertRowid));
}

export function reviewSubmission(id, input = {}) {
  requireSubmissionId(id);

  const { status, feedback } = requireObject(input, "Review");
  const cleanStatus = requireTrimmedString(status, "Status");
  const allowedStatuses = new Set(["Pending", "Approved", "Changes Requested"]);
  if (!allowedStatuses.has(cleanStatus)) {
    throw createInputError("Status must be Pending, Approved, or Changes Requested.");
  }

  if (typeof feedback !== "string") {
    throw createInputError("Feedback must be a string.");
  }

  const cleanFeedback = feedback.trim();
  getSubmissionById(id);

  db.prepare(`
    UPDATE submissions
    SET status = ?, feedback = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(cleanStatus, cleanFeedback, id);

  return getSubmissionById(id);
}
