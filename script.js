
let handle = "";

let ratingProblems = {};
let topicProblems = {};

const API = "https://codeforces.com/api";
const STORAGE_KEY = "cfPulseHandle";

function getElement(id) {
    return document.getElementById(id);
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function problemKey(problem) {
    return `${problem.contestId}-${problem.index}`;
}

function problemURL(problem) {
    return `https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`;
}

async function fetchAPI(endpoint) {
    const response = await fetch(`${API}/${endpoint}`);

    if (!response.ok) {
        throw new Error(`HTTP error: ${response.status}`);
    }

    const data = await response.json();

    if (data.status !== "OK") {
        throw new Error(data.comment || "Codeforces API error");
    }

    return data.result;
}


// GET PROFILE
async function getProfile() {
    const users = await fetchAPI(
        `user.info?handles=${encodeURIComponent(handle)}`
    );

    const user = users[0];

    if (!user) {
        throw new Error("Codeforces user not found.");
    }

    getElement("username").innerText = user.handle;

    getElement("rank").innerText =
        "Rank: " + (user.rank || "Unranked");

    getElement("rating").innerText =
        user.rating ?? "Unrated";

    getElement("maxRating").innerText =
        user.maxRating ?? "Unrated";

    getElement("profileLink").href =
        `https://codeforces.com/profile/${encodeURIComponent(user.handle)}`;
}


// GET SUBMISSIONS
async function getSubmissions() {
    const submissions = await fetchAPI(
        `user.status?handle=${encodeURIComponent(handle)}`
    );

    let solvedProblems = new Set();
    let dailyCount = {};
    let ratingCount = {};
    let topicCount = {};

    ratingProblems = {};
    topicProblems = {};

    // Count unique accepted problems
    for (let i = 0; i < submissions.length; i++) {

        const submission = submissions[i];

        if (submission.verdict !== "OK") continue;

        const problem = submission.problem;
        const key = problemKey(problem);

        if (solvedProblems.has(key)) continue;

        solvedProblems.add(key);

        // Rating statistics
        const rating = problem.rating || "Unrated";

        if (!ratingCount[rating]) {
            ratingCount[rating] = 0;
            ratingProblems[rating] = [];
        }

        ratingCount[rating]++;

        ratingProblems[rating].push(problem);

        // Topic statistics
        const tags = problem.tags || [];

        for (let j = 0; j < tags.length; j++) {

            const topic = tags[j];

            if (!topicCount[topic]) {
                topicCount[topic] = 0;
                topicProblems[topic] = [];
            }

            topicCount[topic]++;

            topicProblems[topic].push(problem);
        }
    }

    getElement("solved").innerText = solvedProblems.size;

    createRecentSubmissions(submissions);

    createRatingGraph(ratingCount);

    createRatingProgress(ratingCount);

    createTopicStats(topicCount);

    createHeatmap(dailyCount, submissions);
}


// RECENT SUBMISSIONS
function createRecentSubmissions(submissions) {

    const container = getElement("submissions");

    let seen = new Set();
    let html = "";
    let shown = 0;

    for (let i = 0; i < submissions.length; i++) {

        const submission = submissions[i];
        const problem = submission.problem;
        const key = problemKey(problem);

        if (seen.has(key)) continue;

        seen.add(key);

        let verdict = submission.verdict || "Pending";
        let verdictClass = "other";

        if (verdict === "OK") {
            verdictClass = "accepted";
        } else if (verdict !== "TESTING") {
            verdictClass = "failed";
        }

        html += `
            <div class="submission-item">

                <a href="${problemURL(problem)}"
                   target="_blank"
                   rel="noopener noreferrer">

                    ${escapeHTML(problem.name)}
                    ↗

                </a>

                <span class="verdict ${verdictClass}">
                    ${escapeHTML(verdict)}
                </span>

            </div>
        `;

        shown++;

        if (shown === 5) break;
    }

    container.innerHTML = shown
        ? `<div class="submission-list">${html}</div>`
        : `<p class="empty-message">No submissions found.</p>`;
}


// RATING DISTRIBUTION
function createRatingGraph(ratingCount) {

    const graph = getElement("ratingGraph");

    const ratings = Object.keys(ratingCount).sort((a, b) => {

        if (a === "Unrated") return 1;
        if (b === "Unrated") return -1;

        return Number(a) - Number(b);
    });

    let maxCount = 0;
    let total = 0;

    for (const rating of ratings) {

        total += ratingCount[rating];

        maxCount = Math.max(maxCount, ratingCount[rating]);
    }

    if (!ratings.length) {

        graph.innerHTML =
            `<p class="empty-message">No solved problems found.</p>`;

        return;
    }

    let html = `
        <div class="rating-summary">
            <h3>${total}</h3>
            <p>Unique problems solved</p>
        </div>

        <div class="rating-bars">
    `;

    for (const rating of ratings) {

        const count = ratingCount[rating];
        const percentage = (count / maxCount) * 100;

        html += `
            <div class="rating-row"
                 onclick="showRatingProblems('${rating}')">

                <span class="rating-label">
                    ${escapeHTML(rating)}
                </span>

                <div class="rating-track">
                    <div class="rating-fill"
                         style="width: ${percentage}%">
                    </div>
                </div>

                <span class="rating-count">
                    ${count}
                </span>

            </div>
        `;
    }

    html += `
        </div>

        <div id="ratingProblemList"></div>
    `;

    graph.innerHTML = html;
}


// RATING PROGRESSION
function createRatingProgress(ratingCount) {

    const container = getElement("ratingProgress");

    const ranges = [
        { label: "800–999", min: 800, max: 999 },
        { label: "1000–1199", min: 1000, max: 1199 },
        { label: "1200–1399", min: 1200, max: 1399 },
        { label: "1400–1599", min: 1400, max: 1599 },
        { label: "1600–1799", min: 1600, max: 1799 },
        { label: "1800+", min: 1800, max: Infinity }
    ];

    let counts = [];
    let maxCount = 0;
    let total = 0;

    for (const range of ranges) {

        let count = 0;

        for (const rating in ratingCount) {

            const value = Number(rating);

            if (value >= range.min && value <= range.max) {
                count += ratingCount[rating];
            }
        }

        counts.push(count);

        total += count;

        maxCount = Math.max(maxCount, count);
    }

    if (!total) {

        container.innerHTML =
            `<p class="empty-message">No rated problems found.</p>`;

        return;
    }

    let html = `
        <p class="section-subtitle">
            Total rated problems: <strong>${total}</strong>
        </p>
    `;

    for (let i = 0; i < ranges.length; i++) {

        const percentage = maxCount
            ? (counts[i] / maxCount) * 100
            : 0;

        html += `
            <div class="progress-item">

                <div class="progress-label">
                    <span>${ranges[i].label}</span>
                    <strong>${counts[i]}</strong>
                </div>

                <div class="progress-track">
                    <div class="progress-fill"
                         style="width: ${percentage}%">
                    </div>
                </div>

            </div>
        `;
    }

    container.innerHTML = html;
}


// TOPIC STATISTICS
function createTopicStats(topicCount) {

    const container = getElement("topicStats");

    const topics = Object.keys(topicCount).sort(
        (a, b) => topicCount[b] - topicCount[a]
    );

    if (!topics.length) {

        container.innerHTML =
            `<p class="empty-message">No topic statistics available.</p>`;

        return;
    }

    const maxCount = topicCount[topics[0]];

    let html = "";

    for (const topic of topics) {

        const count = topicCount[topic];
        const percentage = (count / maxCount) * 100;

        html += `
            <div class="topic-item">

                <div class="topic-label">

                    <span class="topic-name"
                          data-topic="${escapeHTML(topic)}"
                          onclick="showTopicProblems(this.dataset.topic)">

                        ${escapeHTML(topic)} ↗

                    </span>

                    <strong>${count}</strong>

                </div>

                <div class="progress-track">
                    <div class="progress-fill"
                         style="width: ${percentage}%">
                    </div>
                </div>

            </div>
        `;
    }

    container.innerHTML = `
        ${html}
        <div id="topicProblemList"></div>
    `;
}


// SHOW RATING PROBLEMS
function showRatingProblems(rating) {

    const problems = ratingProblems[rating];

    const list = getElement("ratingProblemList");

    if (!problems || !list) return;

    let html = `
        <div class="problem-list-header">

            <h3>
                ${escapeHTML(rating)} Rated Problems (${problems.length})
            </h3>

            <button onclick="closeRatingProblems()">×</button>

        </div>

        <div class="rating-problem-items">
    `;

    for (const problem of problems) {

        html += `
            <a href="${problemURL(problem)}"
               target="_blank"
               rel="noopener noreferrer">

                ${escapeHTML(problem.name)}

                <span>↗</span>

            </a>
        `;
    }

    list.innerHTML = html + "</div>";
}


function closeRatingProblems() {

    const list = getElement("ratingProblemList");

    if (list) list.innerHTML = "";
}


// SHOW TOPIC PROBLEMS
function showTopicProblems(topic) {

    const problems = topicProblems[topic];

    const container = getElement("topicProblemList");

    if (!problems || !container) return;

    let html = `
        <div class="problem-list-header">

            <h3>
                ${escapeHTML(topic)} (${problems.length})
            </h3>

            <button onclick="closeTopicProblems()">×</button>

        </div>

        <div class="rating-problem-items">
    `;

    for (const problem of problems) {

        html += `
            <a href="${problemURL(problem)}"
               target="_blank"
               rel="noopener noreferrer">

                ${escapeHTML(problem.name)}

                <span>↗</span>

            </a>
        `;
    }

    container.innerHTML = html + "</div>";
}


function closeTopicProblems() {

    const container = getElement("topicProblemList");

    if (container) container.innerHTML = "";
}


// DAILY ACTIVITY HEATMAP
function createHeatmap(dailyCount, submissions) {

    const container = getElement("dailyProgress");

    for (const submission of submissions) {

        if (submission.verdict !== "OK") continue;

        const date = new Date(
            submission.creationTimeSeconds * 1000
        );

        const day = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        dailyCount[day] = (dailyCount[day] || 0) + 1;
    }

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const start = new Date(today);

    start.setDate(start.getDate() - 364);

    start.setDate(start.getDate() - start.getDay());

    const totalDays =
        Math.floor((today - start) / 86400000) + 1;

    const totalWeeks = Math.ceil(totalDays / 7);

    let monthHTML = "";

    let previousMonth = -1;

    for (let i = 0; i < totalDays; i++) {

        const date = new Date(start);

        date.setDate(date.getDate() + i);

        const week = Math.floor(i / 7);

        if (date.getMonth() !== previousMonth) {

            const month = date.toLocaleString("en", {
                month: "short"
            });

            monthHTML += `
                <span style="grid-column: ${week + 1}">
                    ${month}
                </span>
            `;

            previousMonth = date.getMonth();
        }
    }

    let html = `
        <div class="heatmap-layout">

            <div class="weekday-labels">
                <span></span>
                <span>Mon</span>
                <span></span>
                <span>Wed</span>
                <span></span>
                <span>Fri</span>
                <span></span>
            </div>

            <div class="heatmap-content">

                <div class="month-labels"
                     style="grid-template-columns: repeat(${totalWeeks}, 13px)">

                    ${monthHTML}

                </div>

                <div class="heatmap">
    `;

    for (let i = 0; i < totalDays; i++) {

        const date = new Date(start);

        date.setDate(date.getDate() + i);

        const day = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        const count = dailyCount[day] || 0;

        let level = 0;

        if (count === 1) level = 1;
        else if (count === 2) level = 2;
        else if (count >= 3) level = 3;

        html += `
            <div class="heat-cell level-${level}"
                 title="${day}: ${count} accepted submissions">

                ${count > 5
                    ? '<span class="fire-icon">🔥</span>'
                    : ''}

            </div>
        `;
    }

    html += `
                </div>

            </div>

        </div>

        <div class="heatmap-legend">

            <span>Less</span>

            <div class="legend-cell level-0"></div>
            <div class="legend-cell level-1"></div>
            <div class="legend-cell level-2"></div>
            <div class="legend-cell level-3"></div>

            <span>More</span>

        </div>
    `;

    container.innerHTML = html;
}


// LOAD USER
async function loadUser() {

    const input = getElement("handleInput");
    const message = getElement("handleMessage");
    const button = getElement("loadUserBtn");

    const newHandle = input.value.trim();

    if (!newHandle) {

        message.innerText = "Please enter a Codeforces handle.";

        return;
    }

    button.disabled = true;

    button.innerText = "Loading...";

    message.innerText = "Checking Codeforces profile...";

    const previousHandle = handle;

    handle = newHandle;

    try {

        // First check the profile
        await getProfile();

        // Then fetch all submissions
        await getSubmissions();

        // Save only after successful loading
        localStorage.setItem(STORAGE_KEY, handle);

        // Show dashboard
        getElement("userPicker").hidden = true;

        getElement("dashboardContent").hidden = false;

        getElement("refreshBtn").hidden = false;

        getElement("changeUserBtn").hidden = false;

        getElement("apiStatus").innerText = "Live Codeforces data";

        getElement("lastUpdated").innerText =
            "Last updated: " + new Date().toLocaleTimeString();

        message.innerText = "";

    } catch (error) {

        console.error("User loading error:", error);

        handle = previousHandle;

        message.innerText =
            "Could not load this profile. Check the handle or try again.";

    } finally {

        button.disabled = false;

        button.innerText = "View Dashboard →";
    }
}


// CHANGE USER
function changeUser() {

    getElement("dashboardContent").hidden = true;

    getElement("userPicker").hidden = false;

    getElement("handleInput").value = handle;

    getElement("handleMessage").innerText = "";

    getElement("refreshBtn").hidden = true;

    getElement("changeUserBtn").hidden = true;
}


// REFRESH DASHBOARD
async function refreshDashboard() {

    const button = getElement("refreshBtn");

    const status = getElement("apiStatus");

    button.disabled = true;

    button.innerHTML = "↻ Loading...";

    status.innerText = "Updating dashboard...";

    getElement("dailyProgress").innerHTML =
        '<p class="loading">Loading activity...</p>';

    try {

        const results = await Promise.allSettled([
            getProfile(),
            getSubmissions()
        ]);

        const errors = results.filter(
            result => result.status === "rejected"
        );

        if (errors.length) {

            throw new Error(
                errors.map(result => result.reason.message).join("; ")
            );
        }

        status.innerText = "Live Codeforces data";

        getElement("lastUpdated").innerText =
            "Last updated: " + new Date().toLocaleTimeString();

    } catch (error) {

        console.error("Dashboard error:", error);

        status.innerText = "Unable to load data";

        getElement("dailyProgress").innerHTML = `
            <p class="error-message">
                Could not fetch Codeforces data.
                Please check your internet connection and try again.
            </p>
        `;

    } finally {

        button.disabled = false;

        button.innerHTML = "<span>↻</span> Refresh";
    }
}


// AUTOMATICALLY LOAD LAST USER
window.addEventListener("DOMContentLoaded", function () {

    const savedHandle = localStorage.getItem(STORAGE_KEY);

    if (savedHandle) {

        getElement("handleInput").value = savedHandle;

        loadUser();
    }

});
