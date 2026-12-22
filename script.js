
let handle = "";

let ratingProblems = {};
let topicProblems = {};
let ratingHistory = [];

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
    const [submissions, history] = await Promise.all([
        fetchAPI(`user.status?handle=${encodeURIComponent(handle)}`),
        fetchAPI(`user.rating?handle=${encodeURIComponent(handle)}`)
    ]);

    ratingHistory = history || [];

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

    createAdvancedAnalytics(submissions, ratingCount, ratingHistory);

    createHeatmap(dailyCount, submissions);
}


// ADVANCED PERFORMANCE ANALYTICS
function createAdvancedAnalytics(submissions, ratingCount, history) {
    createRatingHistoryChart(history || []);
    createDonutChart("difficultyDonut", getDifficultySegments(ratingCount));
    createDonutChart("verdictDonut", getVerdictSegments(submissions));
    createDailyAcceptedChart(submissions);
}

function getDifficultySegments(ratingCount) {
    const ranges = [
        { label: "800–999", min: 800, max: 999, color: "#8b9aab" },
        { label: "1000–1199", min: 1000, max: 1199, color: "#55b88a" },
        { label: "1200–1399", min: 1200, max: 1399, color: "#45a7c7" },
        { label: "1400–1599", min: 1400, max: 1599, color: "#9275d5" },
        { label: "1600+", min: 1600, max: Infinity, color: "#d5aa62" }
    ];
    return ranges.map(range => ({
        label: range.label,
        color: range.color,
        value: Object.keys(ratingCount).reduce((sum, rating) => {
            const value = Number(rating);
            return value >= range.min && value <= range.max ? sum + ratingCount[rating] : sum;
        }, 0)
    })).filter(item => item.value > 0);
}

function getVerdictSegments(submissions) {
    const groups = [
        { label: "Accepted", keys: ["OK"], color: "#55b88a" },
        { label: "Wrong Answer", keys: ["WRONG_ANSWER"], color: "#e16d73" },
        { label: "Time Limit", keys: ["TIME_LIMIT_EXCEEDED"], color: "#d5aa62" },
        { label: "Runtime Error", keys: ["RUNTIME_ERROR"], color: "#9275d5" },
        { label: "Other", keys: [], color: "#718096" }
    ];
    const counts = {};
    for (const submission of submissions) {
        const verdict = submission.verdict || "PENDING";
        counts[verdict] = (counts[verdict] || 0) + 1;
    }
    return groups.map(group => ({
        label: group.label,
        color: group.color,
        value: group.keys.length
            ? group.keys.reduce((sum, key) => sum + (counts[key] || 0), 0)
            : Object.keys(counts).reduce((sum, key) => {
                return ["OK", "WRONG_ANSWER", "TIME_LIMIT_EXCEEDED", "RUNTIME_ERROR"].includes(key)
                    ? sum : sum + counts[key];
            }, 0)
    })).filter(item => item.value > 0);
}

function createDonutChart(containerId, segments) {
    const container = getElement(containerId);
    if (!container) return;
    const total = segments.reduce((sum, item) => sum + item.value, 0);
    if (!total) {
        container.innerHTML = '<p class="empty-message">Not enough data to show this chart yet.</p>';
        return;
    }

    let cursor = 0;
    const stops = segments.map(item => {
        const start = cursor;
        cursor += (item.value / total) * 100;
        return `${item.color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
    }).join(", ");

    const legend = segments.map(item => `
        <div class="donut-legend-item">
            <span class="donut-legend-dot" style="background:${item.color}"></span>
            <span class="donut-legend-name">${escapeHTML(item.label)}</span>
            <strong>${item.value.toLocaleString()}</strong>
            <small>${Math.round(item.value / total * 100)}%</small>
        </div>
    `).join("");

    container.innerHTML = `
        <div class="donut-layout">
            <div class="donut-chart" style="background:conic-gradient(${stops})">
                <div class="donut-hole"><strong>${total.toLocaleString()}</strong><span>Total</span></div>
            </div>
            <div class="donut-legend">${legend}</div>
        </div>
    `;
}

function createRatingHistoryChart(history) {
    const container = getElement("ratingHistoryChart");
    if (!container) return;
    if (!history || history.length < 2) {
        container.innerHTML = '<p class="empty-message">Complete at least two rated contests to see your rating trend.</p>';
        return;
    }

    const width = 760, height = 250;
    const pad = { top: 18, right: 22, bottom: 38, left: 48 };
    const values = history.map(item => Number(item.newRating));
    const min = Math.floor((Math.min(...values) - 80) / 100) * 100;
    const max = Math.ceil((Math.max(...values) + 80) / 100) * 100;
    const x = index => pad.left + index / (history.length - 1) * (width - pad.left - pad.right);
    const y = value => height - pad.bottom - (value - min) / Math.max(1, max - min) * (height - pad.top - pad.bottom);
    const points = history.map((item, index) => `${x(index).toFixed(1)},${y(Number(item.newRating)).toFixed(1)}`).join(" ");
    const area = `${pad.left},${height-pad.bottom} ${points} ${width-pad.right},${height-pad.bottom}`;
    const grid = [];
    for (let tick = min; tick <= max; tick += Math.max(100, Math.ceil((max-min)/4/100)*100)) {
        grid.push(`<line x1="${pad.left}" y1="${y(tick)}" x2="${width-pad.right}" y2="${y(tick)}" class="chart-grid-line"/><text x="${pad.left-10}" y="${y(tick)+4}" text-anchor="end" class="chart-axis-label">${tick}</text>`);
    }
    const firstDate = new Date(history[0].ratingUpdateTimeSeconds * 1000).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
    const lastDate = new Date(history[history.length-1].ratingUpdateTimeSeconds * 1000).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
    const latest = history[history.length-1];
    const change = Number(latest.newRating) - Number(history[history.length-2].newRating);
    container.innerHTML = `
        <div class="rating-chart-summary"><strong>${Number(latest.newRating).toLocaleString()}</strong><span class="${change >= 0 ? 'positive-change' : 'negative-change'}">${change >= 0 ? '+' : ''}${change} last contest</span></div>
        <svg class="rating-history-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Codeforces rating history line chart">
            <defs><linearGradient id="ratingAreaGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d5aa62" stop-opacity=".28"/><stop offset="100%" stop-color="#d5aa62" stop-opacity="0"/></linearGradient></defs>
            ${grid.join("")}
            <polygon points="${area}" fill="url(#ratingAreaGradient)"/>
            <polyline points="${points}" class="rating-line"/>
            <circle cx="${x(history.length-1)}" cy="${y(Number(latest.newRating))}" r="5" class="rating-last-point"/>
            <text x="${pad.left}" y="${height-10}" class="chart-axis-label">${firstDate}</text>
            <text x="${width-pad.right}" y="${height-10}" text-anchor="end" class="chart-axis-label">${lastDate}</text>
        </svg>
        <p class="chart-footnote">${history.length} rated contests · Peak: ${Math.max(...values).toLocaleString()}</p>
    `;
}

function createDailyAcceptedChart(submissions) {
    const container = getElement("dailyBarsChart");
    if (!container) return;
    const counts = {};
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let offset = 29; offset >= 0; offset--) {
        const date = new Date(today);
        date.setDate(today.getDate() - offset);
        const key = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
        counts[key] = 0;
    }
    for (const submission of submissions) {
        if (submission.verdict !== "OK") continue;
        const date = new Date(submission.creationTimeSeconds * 1000);
        const key = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
        if (Object.prototype.hasOwnProperty.call(counts, key)) counts[key]++;
    }
    const values = Object.entries(counts);
    const max = Math.max(1, ...values.map(item => item[1]));
    const total = values.reduce((sum, item) => sum + item[1], 0);
    const bars = values.map(([date, count], index) => `
        <div class="daily-bar-column" title="${date}: ${count} accepted submissions">
            <span class="daily-bar-value">${count || ""}</span>
            <div class="daily-bar-track"><div class="daily-bar-fill" style="height:${count / max * 100}%"></div></div>
            ${index % 5 === 0 || index === 29 ? `<small>${date.slice(5)}</small>` : `<small></small>`}
        </div>
    `).join("");
    container.innerHTML = `
        <div class="daily-chart-summary"><strong>${total}</strong><span>accepted submissions in 30 days</span></div>
        <div class="daily-bars">${bars}</div>
        <p class="chart-footnote">Peak day: ${max} accepted submissions</p>
    `;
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
            <div class="progress-item clickable-progress"
                 onclick="showRangeProblems(${ranges[i].min}, ${ranges[i].max}, '${ranges[i].label}')">

                <div class="progress-label">
                    <span>${ranges[i].label} ↗</span>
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

    container.innerHTML = html;
}


// PROBLEM EXPLORER
let explorerProblems = [];

function openProblemExplorer(problems, title) {
    const container = getElement("problemExplorerContent");
    const section = getElement("problemExplorer");
    if (!container || !section) return;

    explorerProblems = problems || [];

    let html = `
        <div class="explorer-toolbar">
            <div>
                <h3>${escapeHTML(title)} <span class="explorer-count">${explorerProblems.length}</span></h3>
                <p class="explorer-hint">Select a problem to open it on Codeforces.</p>
            </div>
            <div class="explorer-controls">
                <input type="search" id="problemSearch" placeholder="Search these problems..." oninput="filterExplorerProblems()" aria-label="Search problems">
                <button class="explorer-clear" onclick="clearProblemExplorer()">Clear</button>
            </div>
        </div>
        <div id="explorerProblemList" class="rating-problem-items explorer-problem-items">
    `;

    if (!explorerProblems.length) {
        html += `<p class="empty-message">No problems found for this selection.</p>`;
    } else {
        for (const problem of explorerProblems) {
            html += `
                <a href="${problemURL(problem)}" target="_blank" rel="noopener noreferrer" data-problem-name="${escapeHTML(problem.name.toLowerCase())}">
                    <span>${escapeHTML(problem.name)}</span><span>↗</span>
                </a>
            `;
        }
    }

    container.innerHTML = html + `</div>`;

    requestAnimationFrame(() => {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
    });
}

function filterExplorerProblems() {
    const input = getElement("problemSearch");
    const list = getElement("explorerProblemList");
    if (!input || !list) return;

    const query = input.value.trim().toLowerCase();
    const links = list.querySelectorAll("a[data-problem-name]");
    let visible = 0;

    links.forEach(link => {
        const matches = link.dataset.problemName.includes(query);
        link.hidden = !matches;
        if (matches) visible++;
    });

    let empty = list.querySelector(".explorer-no-results");
    if (!visible && links.length) {
        if (!empty) {
            empty = document.createElement("p");
            empty.className = "empty-message explorer-no-results";
            empty.textContent = "No matching problems. Try another search.";
            list.appendChild(empty);
        }
    } else if (empty) {
        empty.remove();
    }
}

function clearProblemExplorer() {
    const container = getElement("problemExplorerContent");
    if (!container) return;
    explorerProblems = [];
    container.innerHTML = `
        <div class="explorer-empty">
            <span class="explorer-empty-icon">⌕</span>
            <h3>Your problems will appear here</h3>
            <p>Click any topic, rating or rating range in Analytics.</p>
        </div>
    `;
}

function showRangeProblems(min, max, label) {
    let problems = [];
    for (const rating in ratingProblems) {
        const value = Number(rating);
        if (value >= min && value <= max) {
            problems = problems.concat(ratingProblems[rating]);
        }
    }
    openProblemExplorer(problems, `${label} Rated Problems`);
}

function closeRangeProblems() { clearProblemExplorer(); }

function showRatingProblems(rating) {
    openProblemExplorer(ratingProblems[rating] || [], `${rating} Rated Problems`);
}

function closeRatingProblems() { clearProblemExplorer(); }

function showTopicProblems(topic) {
    openProblemExplorer(topicProblems[topic] || [], `${topic} Problems`);
}

function closeTopicProblems() { clearProblemExplorer(); }


// STREAK SECTION
function createStreakSection(dailyCount) {
    const container = getElement("streakContent");
    if (!container) return;

    const activeDates = Object.keys(dailyCount).sort();
    const activeDays = activeDates.length;

    function dateKey(date) {
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function dayNumber(key) {
        const parts = key.split("-").map(Number);
        return Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000;
    }

    // Current streak includes today, or yesterday if today has no accepted submission yet.
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayKey = dateKey(today);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = dateKey(yesterday);

    let currentStreak = 0;
    let checkDate = new Date(today);

    if (!dailyCount[todayKey]) {
        if (dailyCount[yesterdayKey]) {
            checkDate = yesterday;
        } else {
            checkDate = null;
        }
    }

    while (checkDate) {
        const key = dateKey(checkDate);
        if (!dailyCount[key]) break;
        currentStreak++;
        checkDate.setDate(checkDate.getDate() - 1);
    }

    // Longest consecutive run across all accepted-submission dates returned by the API.
    let longestStreak = 0;
    let runningStreak = 0;
    let previousDay = null;

    for (const key of activeDates) {
        const currentDay = dayNumber(key);

        if (previousDay !== null && currentDay === previousDay + 1) {
            runningStreak++;
        } else {
            runningStreak = 1;
        }

        longestStreak = Math.max(longestStreak, runningStreak);
        previousDay = currentDay;
    }

    let calendarHTML = "";
    for (let i = 29; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(today.getDate() - i);
        const key = dateKey(date);
        const count = dailyCount[key] || 0;

        calendarHTML += `
            <div class="streak-day ${count ? "active" : ""}"
                 title="${key}: ${count} accepted submission${count === 1 ? "" : "s"}">
            </div>
        `;
    }

    container.innerHTML = `
        <div class="streak-stats">
            <div class="streak-stat current">
                <span class="streak-emoji">🔥</span>
                <div>
                    <strong>${currentStreak}</strong>
                    <span>Current streak</span>
                </div>
            </div>
            <div class="streak-stat">
                <span class="streak-emoji">🏆</span>
                <div>
                    <strong>${longestStreak}</strong>
                    <span>Longest streak</span>
                </div>
            </div>
            <div class="streak-stat">
                <span class="streak-emoji">📅</span>
                <div>
                    <strong>${activeDays}</strong>
                    <span>Active days</span>
                </div>
            </div>
        </div>
        <div class="streak-calendar-wrap">
            <div class="streak-calendar-heading">
                <span>Last 30 days</span>
                <span class="streak-calendar-note">Each square = one day</span>
            </div>
            <div class="streak-calendar">${calendarHTML}</div>
        </div>
    `;
}


// DAILY ACTIVITY HEATMAP — optimized rendering
function createHeatmap(dailyCount, submissions) {
    const container = getElement("dailyProgress");

    // Count accepted submissions by local calendar date.
    for (const submission of submissions) {
        if (submission.verdict !== "OK") continue;

        const date = new Date(submission.creationTimeSeconds * 1000);
        const day = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        dailyCount[day] = (dailyCount[day] || 0) + 1;
    }

    createStreakSection(dailyCount);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const start = new Date(today);
    start.setDate(start.getDate() - 364);
    start.setDate(start.getDate() - start.getDay());

    const totalDays = Math.floor((today - start) / 86400000) + 1;
    const totalWeeks = Math.ceil(totalDays / 7);

    let monthHTML = "";
    let cellsHTML = "";
    let previousMonth = -1;

    // Walk the calendar once instead of creating a Date twice per day.
    const date = new Date(start);

    for (let i = 0; i < totalDays; i++) {
        const week = Math.floor(i / 7);

        if (date.getMonth() !== previousMonth) {
            const month = date.toLocaleString("en", { month: "short" });
            monthHTML += `
                <span style="grid-column: ${week + 1}">
                    ${month}
                </span>
            `;
            previousMonth = date.getMonth();
        }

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

        cellsHTML += `
            <div class="heat-cell level-${level}"
                 title="${day}: ${count} accepted submissions"
                 aria-label="${day}: ${count} accepted submissions">
                ${count > 5 ? '<span class="fire-icon">🔥</span>' : ''}
            </div>
        `;

        date.setDate(date.getDate() + 1);
    }

    container.innerHTML = `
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
                    ${cellsHTML}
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



// PREMIUM MICRO-INTERACTIONS
function setupPremiumEffects() {
    const reduceMotion = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const particleLayer = getElement("codeParticles");
    if (particleLayer && !particleLayer.dataset.ready) {
        const symbols = [
            "{ }", "</>", "01", "int", "while", "cout", "&&", "=>",
            "for()", "O(log n)", "vector", "DP", "return 0;", "0101",
            "solve()", "NULL", "++i", "[]"
        ];

        symbols.forEach((symbol, index) => {
            const particle = document.createElement("span");
            particle.className = "code-particle";
            particle.textContent = symbol;
            particle.style.left = `${(index * 37 + 7) % 96}%`;
            particle.style.top = `${(index * 53 + 12) % 82}%`;
            particle.style.setProperty("--particle-delay", `${(index % 9) * -1.4}s`);
            particle.style.setProperty("--particle-duration", `${13 + (index % 6) * 2}s`);
            particleLayer.appendChild(particle);
        });

        particleLayer.dataset.ready = "true";
    }

    if (reduceMotion) return;

    // A soft gold spotlight follows the pointer on desktop only.
    const canHover = window.matchMedia &&
        window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    if (canHover && !document.body.dataset.spotlightReady) {
        let pointerFrame = null;

        document.addEventListener("pointermove", event => {
            if (pointerFrame) return;

            pointerFrame = requestAnimationFrame(() => {
                document.body.style.setProperty("--mouse-x", `${event.clientX}px`);
                document.body.style.setProperty("--mouse-y", `${event.clientY}px`);
                pointerFrame = null;
            });
        }, { passive: true });

        document.body.dataset.spotlightReady = "true";
    }

    // Gentle card tilt. The activity heatmap is deliberately excluded
    // to keep its rendering lightweight.
    if (canHover && !document.body.dataset.tiltReady) {
        const cards = document.querySelectorAll(
            ".profile-card, .stat-card, .streak-panel, " +
            ".dashboard-grid > .panel, .problem-explorer-panel"
        );

        cards.forEach(card => {
            card.classList.add("premium-tilt");

            card.addEventListener("pointermove", event => {
                const rect = card.getBoundingClientRect();
                const x = (event.clientX - rect.left) / rect.width;
                const y = (event.clientY - rect.top) / rect.height;

                const rotateY = (x - 0.5) * 3.2;
                const rotateX = (0.5 - y) * 2.6;

                card.style.setProperty("--tilt-x", `${rotateX.toFixed(2)}deg`);
                card.style.setProperty("--tilt-y", `${rotateY.toFixed(2)}deg`);
            }, { passive: true });

            card.addEventListener("pointerleave", () => {
                card.style.setProperty("--tilt-x", "0deg");
                card.style.setProperty("--tilt-y", "0deg");
            });
        });

        document.body.dataset.tiltReady = "true";
    }
}

// AUTOMATICALLY LOAD LAST USER
window.addEventListener("DOMContentLoaded", function () {

    setupPremiumEffects();

    const savedHandle = localStorage.getItem(STORAGE_KEY);

    if (savedHandle) {

        getElement("handleInput").value = savedHandle;

        loadUser();
    }

});
