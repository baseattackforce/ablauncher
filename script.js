const KEY = "openerUrl";

const store = {
    get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} }
};

function normalize(raw) {
    let url = raw.trim();
    if (!url) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = "https://" + url;
    try { return new URL(url).href; } catch (e) { return null; }
}

function launch(url, win = window.open("about:blank")) {
    if (!win) return false;

    const esc = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

    win.document.write(`<!DOCTYPE html>
<html>
<head>
    <title>Loading...</title>
    <style>
        html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; }
        iframe { border: none; width: 100%; height: 100%; }
    </style>
</head>
<body>
    <iframe src="${esc}"></iframe>
</body>
</html>`);
    win.document.close();

    // Set from the opener as well so it survives the document.write reset,
    // and arm it on the first click too: Chrome only shows the
    // "Are you sure you want to leave?" prompt once the page has had a
    // user interaction.
    const guard = (e) => { e.preventDefault(); e.returnValue = ""; return ""; };
    win.addEventListener("beforeunload", guard);
    win.onbeforeunload = guard;
    return true;
}

// Close this tab if the browser allows it. window.close() only works on tabs
// a script opened, so otherwise blank it out instead of leaving the launcher.
function closeSelf() {
    window.close();
    setTimeout(() => { if (!window.closed) location.replace("about:blank"); }, 300);
}

const setup = document.getElementById("setup");
const saved = document.getElementById("saved");
const status = document.getElementById("status");

function showSaved(url) {
    setup.hidden = true;
    saved.hidden = false;
    document.getElementById("launchBtn").onclick = () => run(url);
}

function run(url) {
    if (dataMode) return runData(url);
    if (launch(url)) {
        closeSelf();
    } else {
        status.textContent = "Popup blocked. Allow popups for this site, then press Launch.";
    }
}

document.getElementById("openBtn").onclick = () => {
    const url = normalize(document.getElementById("urlInput").value);
    if (!url) return alert("Enter a valid URL first");
    store.set(url);
    showSaved(url);
    run(url);
};

document.getElementById("changeBtn").onclick = () => {
    store.clear();
    saved.hidden = true;
    setup.hidden = false;
};

const params = new URLSearchParams(location.search);
const dataMode = params.has("data");
if (params.has("reset")) store.clear();

// Popup blocked and nothing to click: show the page in this tab instead, so
// it still goes straight there. The address bar keeps this site's URL.
function embedHere(url) {
    const esc = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    document.open();
    document.write(`<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Loading...</title>
    <style>
        html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; }
        iframe { border: none; width: 100%; height: 100%; }
    </style>
</head>
<body>
    <iframe src="${esc}"></iframe>
</body>
</html>`);
    document.close();
    window.onbeforeunload = (e) => { e.preventDefault(); e.returnValue = ""; return ""; };
}

// Keep relative assets and links pointing at the fetched page's original location.
async function toDataUrl(url) {
    const target = new URL(url);
    if (target.protocol === "data:") return url;
    if (!["http:", "https:"].includes(target.protocol)) {
        throw new Error("Data mode supports HTTP, HTTPS, or data URLs.");
    }
    const response = await fetch(url);
    if (!response.ok) throw new Error(`The site returned HTTP ${response.status}.`);
    const type = response.headers.get("content-type") || "";
    if (type && !/^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(type)) {
        throw new Error("Data mode requires an HTML page.");
    }
    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const sourceUrl = response.url || url;
    const originalBase = doc.querySelector("base[href]");
    const base = doc.createElement("base");
    base.href = originalBase
        ? new URL(originalBase.getAttribute("href"), sourceUrl).href
        : sourceUrl;
    doc.head.prepend(base);
    // Put the charset before any non-ASCII content, regardless of the source encoding.
    doc.querySelectorAll("meta[charset], meta[http-equiv]").forEach(meta => {
        if (meta.hasAttribute("charset") ||
            meta.getAttribute("http-equiv").toLowerCase() === "content-type") meta.remove();
    });
    const charset = doc.createElement("meta");
    charset.setAttribute("charset", "utf-8");
    doc.head.prepend(charset);
    return "data:text/html;charset=utf-8," + encodeURIComponent(
        "<!DOCTYPE html>\n" + doc.documentElement.outerHTML
    );
}

let dataLoading = false;
async function runData(url, automatic = false) {
    if (dataLoading) return;
    dataLoading = true;
    // Reserve the popup before fetching, while a button click still grants permission.
    const win = window.open("about:blank");
    status.textContent = "Fetching saved page...";
    document.getElementById("launchBtn").disabled = true;
    document.getElementById("changeBtn").disabled = true;
    if (win) win.document.body.textContent = "Fetching saved page...";
    try {
        const dataUrl = await toDataUrl(url);
        if (win && !win.closed) {
            launch(dataUrl, win);
            closeSelf();
        } else if (automatic && !win) {
            embedHere(dataUrl);
        } else {
            status.textContent = "Popup blocked or closed. Allow popups, then press Launch.";
        }
    } catch (error) {
        if (win && !win.closed) win.close();
        status.textContent = error instanceof TypeError
            ? "Could not fetch this page. The site may block cross-origin fetching (CORS), or the network may be unavailable."
            : error.message;
    } finally {
        dataLoading = false;
        document.getElementById("launchBtn")?.removeAttribute("disabled");
        document.getElementById("changeBtn")?.removeAttribute("disabled");
    }
}

const existing = store.get();
if (existing && dataMode) {
    showSaved(existing);
    runData(existing, true);
} else if (existing) {
    if (launch(existing)) {
        closeSelf();
    } else {
        embedHere(existing);
    }
}
