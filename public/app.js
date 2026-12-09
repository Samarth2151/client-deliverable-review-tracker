const elements = {
  countTotal: document.querySelector("#countTotal"),
  countPending: document.querySelector("#countPending"),
  countApproved: document.querySelector("#countApproved"),
  countChangesRequested: document.querySelector("#countChangesRequested"),
  filterButtons: [...document.querySelectorAll("[data-filter]")],
  queueCount: document.querySelector("#queueCount"),
  queueMessage: document.querySelector("#queueMessage"),
  submissionForm: document.querySelector("#submissionForm"),
  submissionList: document.querySelector("#submissionList"),
  submissionMessage: document.querySelector("#submissionMessage"),
  submitDeliverable: document.querySelector("#submitDeliverable")
};

let submissions = [];
let activeFilter = "all";

const statusClassByValue = {
  Pending: "pending",
  Approved: "approved",
  "Changes Requested": "changes-requested"
};

function createElement(tagName, className, text) {
  const node = document.createElement(tagName);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function setAlert(alertElement, message, kind = "error") {
  alertElement.textContent = message;
  alertElement.className = `alert alert--${kind}`;
  alertElement.hidden = !message;
}

async function readJsonResponse(response) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const message = typeof payload.error === "string" ? payload.error : "The request could not be completed.";
    throw new Error(message);
  }

  return payload;
}

function setSummaryCounters() {
  const counts = {
    Pending: 0,
    Approved: 0,
    "Changes Requested": 0
  };

  for (const submission of submissions) {
    if (Object.hasOwn(counts, submission.status)) {
      counts[submission.status] += 1;
    }
  }

  elements.countTotal.textContent = String(submissions.length);
  elements.countPending.textContent = String(counts.Pending);
  elements.countApproved.textContent = String(counts.Approved);
  elements.countChangesRequested.textContent = String(counts["Changes Requested"]);
}

function formatTimestamp(value) {
  if (typeof value !== "string" || !value.trim()) {
    return "Not available";
  }

  const timestamp = value.trim();
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(timestamp)
    ? `${timestamp.replace(" ", "T")}Z`
    : timestamp;
  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) {
    return timestamp;
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function addMetadataItem(parent, label, value) {
  const item = createElement("span", "meta-item");
  item.append(
    createElement("span", "meta-label", `${label}:`),
    createElement("span", "meta-value", formatTimestamp(value))
  );
  parent.append(item);
}

function getSafeRepositoryUrl(value) {
  if (typeof value !== "string" || /\s/.test(value)) {
    return null;
  }

  const pattern = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/;
  const match = value.match(pattern);
  if (!match || match[1] === ".." || match[2] === "..") {
    return null;
  }

  return value;
}

function addRepositoryLink(parent, value) {
  if (typeof value !== "string" || !value) {
    return;
  }

  const safeUrl = getSafeRepositoryUrl(value);
  if (!safeUrl) {
    parent.append(createElement("span", "repository-link repository-link--invalid", value));
    return;
  }

  const link = createElement("a", "repository-link", safeUrl);
  link.href = safeUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  parent.append(link);
}

function createFeedbackPanel(submission) {
  const statusClass = statusClassByValue[submission.status];
  const panelClass = statusClass === "approved" || statusClass === "changes-requested"
    ? `feedback-panel feedback-panel--${statusClass}`
    : "feedback-panel";
  const panel = createElement("section", panelClass);
  panel.setAttribute("aria-label", "Reviewer feedback");
  panel.append(createElement("span", "feedback-label", "Reviewer feedback"));

  const feedback = typeof submission.feedback === "string" ? submission.feedback.trim() : "";
  panel.append(createElement("p", "feedback-copy", feedback || "No reviewer feedback yet."));
  return panel;
}

function createReviewForm(submission) {
  const form = createElement("form", "review-form");
  form.noValidate = true;
  form.append(createElement("p", "review-form__heading", "Update review"));

  const fields = createElement("div", "review-fields");
  const statusField = createElement("div", "review-field");
  const statusId = `review-status-${submission.id}`;
  const statusLabel = createElement("label", "", "Decision");
  statusLabel.htmlFor = statusId;
  const statusSelect = createElement("select");
  statusSelect.id = statusId;
  statusSelect.name = "status";
  statusSelect.append(
    new Option("Approved", "Approved"),
    new Option("Changes Requested", "Changes Requested")
  );
  statusSelect.value = submission.status === "Changes Requested" ? "Changes Requested" : "Approved";
  statusField.append(statusLabel, statusSelect);

  const feedbackField = createElement("div", "review-field");
  const feedbackId = `review-feedback-${submission.id}`;
  const feedbackLabel = createElement("label", "", "Feedback");
  feedbackLabel.htmlFor = feedbackId;
  const feedbackInput = createElement("textarea");
  feedbackInput.id = feedbackId;
  feedbackInput.name = "feedback";
  feedbackInput.rows = 3;
  feedbackInput.placeholder = "Add clear, actionable review notes…";
  feedbackInput.value = typeof submission.feedback === "string" ? submission.feedback : "";
  const feedbackHint = createElement("p", "review-hint");
  feedbackHint.id = `review-hint-${submission.id}`;
  feedbackInput.setAttribute("aria-describedby", feedbackHint.id);
  feedbackField.append(feedbackLabel, feedbackInput, feedbackHint);
  fields.append(statusField, feedbackField);

  const errorMessage = createElement("div", "alert alert--error alert--card");
  errorMessage.setAttribute("role", "alert");
  errorMessage.hidden = true;

  const submitButton = createElement("button", "button button--secondary button--review", "Submit Review");
  submitButton.type = "submit";
  form.append(fields, errorMessage, submitButton);

  function updateFeedbackRequirement() {
    const required = statusSelect.value === "Changes Requested";
    feedbackInput.required = required;
    feedbackInput.setAttribute("aria-required", String(required));
    feedbackHint.textContent = required
      ? "Required when requesting changes."
      : "Optional for approval.";
  }

  statusSelect.addEventListener("change", updateFeedbackRequirement);
  updateFeedbackRequirement();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setAlert(errorMessage, "");

    const status = statusSelect.value.trim();
    const feedback = feedbackInput.value.trim();
    if (status === "Changes Requested" && !feedback) {
      setAlert(errorMessage, "Feedback is required when requesting changes.");
      feedbackInput.focus();
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Saving…";

    try {
      const response = await fetch(`/api/submissions/${encodeURIComponent(String(submission.id))}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, feedback })
      });
      await readJsonResponse(response);
      await loadSubmissions();
    } catch (error) {
      setAlert(errorMessage, error.message || "Unable to submit this review.");
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Submit Review";
    }
  });

  return form;
}

function createSubmissionCard(submission) {
  const article = createElement("article", "submission-card");
  const header = createElement("div", "submission-card__header");
  const titleBlock = createElement("div", "submission-card__title-block");
  const title = createElement(
    "h3",
    "submission-card__title",
    typeof submission.project_title === "string" ? submission.project_title : "Untitled project"
  );
  titleBlock.append(title);
  addRepositoryLink(titleBlock, submission.github_url);

  const status = typeof submission.status === "string" ? submission.status : "Unknown";
  const statusClass = statusClassByValue[status] || "unknown";
  const statusBadge = createElement("span", `status-pill status-pill--${statusClass}`, status);
  statusBadge.setAttribute("aria-label", `Status: ${status}`);
  header.append(titleBlock, statusBadge);

  const summary = createElement(
    "p",
    "submission-summary",
    typeof submission.summary === "string" ? submission.summary : "No summary provided."
  );

  const metadata = createElement("div", "submission-meta");
  addMetadataItem(metadata, "Submitted", submission.created_at);
  addMetadataItem(metadata, "Updated", submission.updated_at);

  article.append(header, summary, metadata, createFeedbackPanel(submission), createReviewForm(submission));
  return article;
}

function renderSubmissions() {
  const filtered = activeFilter === "all"
    ? submissions
    : submissions.filter((submission) => submission.status === activeFilter);

  elements.submissionList.replaceChildren();
  elements.queueCount.textContent = activeFilter === "all"
    ? `${filtered.length} ${filtered.length === 1 ? "submission" : "submissions"}`
    : `${filtered.length} of ${submissions.length} submissions`;

  if (filtered.length === 0) {
    const emptyState = createElement("div", "empty-state");
    if (submissions.length === 0) {
      emptyState.append(
        createElement("h3", "", "No submissions yet"),
        createElement("p", "", "Submit a deliverable to start the review queue.")
      );
    } else {
      emptyState.append(
        createElement("h3", "", "No matching submissions"),
        createElement("p", "", "There are no submissions in this status. Choose another filter to view the queue.")
      );
    }
    elements.submissionList.append(emptyState);
    return;
  }

  const cards = document.createDocumentFragment();
  for (const submission of filtered) {
    cards.append(createSubmissionCard(submission));
  }
  elements.submissionList.append(cards);
}

function updateFilterButtons() {
  for (const button of elements.filterButtons) {
    const selected = button.dataset.filter === activeFilter;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
}

async function loadSubmissions() {
  elements.submissionList.setAttribute("aria-busy", "true");
  setAlert(elements.queueMessage, "");

  try {
    const response = await fetch("/api/submissions");
    const result = await readJsonResponse(response);
    if (!Array.isArray(result)) {
      throw new Error("The submissions response was not a list.");
    }

    submissions = result;
    setSummaryCounters();
    renderSubmissions();
  } catch (error) {
    elements.submissionList.replaceChildren();
    elements.queueCount.textContent = "Queue unavailable";
    setAlert(elements.queueMessage, error.message || "Unable to load submissions.");
  } finally {
    elements.submissionList.setAttribute("aria-busy", "false");
  }
}

elements.filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    updateFilterButtons();
    renderSubmissions();
  });
});

elements.submissionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setAlert(elements.submissionMessage, "");

  const formData = new FormData(elements.submissionForm);
  const payload = {
    project_title: String(formData.get("project_title") ?? "").trim(),
    github_url: String(formData.get("github_url") ?? "").trim(),
    summary: String(formData.get("summary") ?? "").trim()
  };

  elements.submitDeliverable.disabled = true;
  elements.submitDeliverable.querySelector("span").textContent = "Submitting…";

  try {
    const response = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    await readJsonResponse(response);
    elements.submissionForm.reset();
    activeFilter = "all";
    updateFilterButtons();
    setAlert(elements.submissionMessage, "Deliverable submitted as Pending.", "success");
    await loadSubmissions();
  } catch (error) {
    setAlert(elements.submissionMessage, error.message || "Unable to submit this deliverable.");
  } finally {
    elements.submitDeliverable.disabled = false;
    elements.submitDeliverable.querySelector("span").textContent = "Submit for Review";
  }
});

updateFilterButtons();
loadSubmissions();
