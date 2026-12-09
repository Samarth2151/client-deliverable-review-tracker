# Client Deliverable Review Tracker

**Due date:** December 10, 2026

## Overview

Client deliverable links and review notes often get scattered across team chats, making it hard for developers and reviewers to find the latest version or decision. This project brings those handoffs into one workflow: developers submit a project title, GitHub repository, and summary; reviewers approve the work or request changes with feedback; and the queue shows each submission's current status.

## Tech stack

- Node.js
- Express
- better-sqlite3
- SQLite
- HTML
- CSS
- Vanilla JavaScript

## Folder structure

```text
D:\Samarth\DOJO\
├── data/                   # Created by db.js; contains the SQLite database
│   └── deliverables.db
├── public/
│   ├── app.js               # Submission, queue, and review interactions
│   ├── index.html           # Developer and reviewer screens
│   └── styles.css           # Responsive interface styles
├── .gitignore
├── db.js                    # SQLite setup, seed data, and data helpers
├── package.json
├── package-lock.json
├── README.md
├── server.js                # Express server and REST API
└── TEST_LOG.md
```

The database is created at `data/deliverables.db` when the server starts. On a new, empty database, the app inserts three demo submissions so the queue has Pending, Approved, and Changes Requested examples.

## Local setup and start

Run these commands in PowerShell:

```powershell
cd D:\Samarth\DOJO
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Leave the server running while using the tracker. Press **Ctrl+C** in the terminal to stop it.

## REST API

All responses use JSON. Validation and missing-record errors use the shape `{ "error": "..." }`.

### `GET /api/submissions`

Returns all submissions as a JSON array with HTTP 200. Each record includes its ID, project title, GitHub URL, summary, status, reviewer feedback, and created/updated timestamps.

### `POST /api/submissions`

Creates a submission with HTTP 201. The server trims string values and requires a non-empty project title and summary, plus a GitHub repository URL in `https://github.com/owner/repo` format.

Example request:

```json
{
  "project_title": "Northstar Client Portal",
  "github_url": "https://github.com/example/northstar-client-portal",
  "summary": "A responsive client portal with project milestones and file sharing."
}
```

New submissions start with status `Pending` and empty feedback. Invalid fields return HTTP 400 with a JSON error.

### `PATCH /api/submissions/:id/review`

Updates a submission's review and returns the updated record with HTTP 200. The ID must be a positive integer. `status` must be `Approved` or `Changes Requested`. `feedback` may be omitted or `null` for approval; it is trimmed by the server. A Changes Requested decision requires non-empty feedback after trimming. Invalid input returns HTTP 400; an unknown submission ID returns HTTP 404.

Example request:

```json
{
  "status": "Changes Requested",
  "feedback": "Please add inline validation to the billing fields."
}
```

## Developer and reviewer workflows

### Approve a deliverable

1. Start the app using the commands above and open `http://localhost:3000`.
2. In **Submit a deliverable**, enter a project title, a GitHub repository URL, and a short summary. Select **Submit for Review**.
3. Confirm the success message says the deliverable was submitted as Pending and that it appears in the queue.
4. On that submission card, set **Decision** to **Approved**. Feedback is optional for an approval.
5. Select **Submit Review**. The card and Approved counter update to show the decision.

### Request changes

1. Submit another deliverable or choose an existing card in the queue.
2. Set **Decision** to **Changes Requested**. The feedback field is marked as required.
3. If feedback is blank or contains only spaces, submit the review to see the inline validation message. Sending the same incomplete review directly to the API returns HTTP 400 with `Feedback is required when requesting changes.`
4. Enter clear, actionable feedback, such as `Please add inline validation to the billing fields.`, and select **Submit Review** again.
5. Confirm the card shows Changes Requested and displays the saved reviewer feedback.

### Confirm data is retained after a restart

Stop the server with **Ctrl+C**, run `npm start` again, and reload the page. Submissions, review statuses, and feedback remain in SQLite at `data/deliverables.db`.
