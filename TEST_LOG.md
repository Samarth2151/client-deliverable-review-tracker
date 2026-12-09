# Test Log

**Project:** Client Deliverable Review Tracker  
**Due date:** December 10, 2026  
**Test date:** December 9, 2026  
**Result:** All listed checks passed.

## Test environment

The API checks ran against a temporary copy of `server.js` and `db.js` with an isolated `data/deliverables.db`. The existing `node_modules` directory supplied the project dependencies. The project's working database and source files were not changed by these checks. The test started the server on a temporary port, stopped it, then started a fresh server process against the same test database.

## Test cases and results

| # | Test case | Expected result | Actual result |
|---|---|---|---|
| 1 | Submit a project with malformed GitHub URL `https://github.com/owner/../repo`. | HTTP 400 and `{ "error": "Please enter a valid GitHub repository URL (https://github.com/owner/repo)." }`; no submission is created. | **PASS.** Received HTTP 400 with the specified error message. |
| 2 | Review a Pending submission as Changes Requested with whitespace-only feedback, then with feedback omitted. | Both requests return HTTP 400 and `{ "error": "Feedback is required when requesting changes." }`. | **PASS.** Both requests returned HTTP 400 with the specified message. |
| 3 | Submit Changes Requested with non-empty feedback, then submit an Approved decision for another record. | Each request returns HTTP 200; feedback is trimmed; the status and feedback are saved in SQLite. | **PASS.** Both requests returned HTTP 200. A parameterized SQLite query confirmed `Changes Requested` and its trimmed feedback on one record, and `Approved` with its trimmed feedback on the other. |
| 4 | Stop the server after the updates and start a fresh server process against the same database. | GET returns all original records with their review decisions and feedback retained. | **PASS.** After restart, GET returned all 3 records with both review statuses and feedback unchanged. The isolated harness stopped and relaunched the server process; the interactive Ctrl+C / `npm start` steps are documented in the README. |

## Bug Found & Fixed

**Whitespace-only feedback could be mistaken for a provided review note** if the server checked the raw string before trimming it. The review handler now trims feedback before checking whether it is empty. When the decision is Changes Requested, empty or whitespace-only feedback is rejected with HTTP 400; a non-empty trimmed note is saved. Test case 2 verifies the rejection, and test case 3 verifies the successful review.
