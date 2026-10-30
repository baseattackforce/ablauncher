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
    document.getElementById("dataOutput").hidden = true;
    document.getElementById("dataUrl").value = "";
    document.getElementById("launchBtn").hidden = false;
    saved.hidden = true;
    setup.hidden = false;
};

const params = new URLSearchParams(location.search);
const dataMode = params.has("data");
if (params.has("reset")) store.clear();
if (dataMode) {
    document.title = "Data URL launcher";
    document.getElementById("openBtn").textContent = "Save and generate";
    document.getElementById("launchBtn").textContent = "Generate data URL";
}

document.getElementById("copyBtn").onclick = async () => {
    const field = document.getElementById("dataUrl");
    try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = "Copied. Paste into the address bar and press Enter.";
    } catch (error) {
        field.focus();
        field.select();
        field.setSelectionRange(0, field.value.length);
        status.textContent = "Copy is unavailable. Copy the selected URL, then paste it into the address bar and press Enter.";
    }
};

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

// A data document wraps the live site rather than copying its HTML. The site
// keeps its HTTPS origin and assets. Cookie and embedding rules still apply.
function toDataUrl(url) {
    const target = new URL(url);
    if (!["http:", "https:", "data:"].includes(target.protocol)) {
        throw new Error("Data mode supports HTTP, HTTPS, or data URLs.");
    }
    const esc = target.href.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
        .replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Launcher</title>
    <style>
        html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; }
        iframe { display: block; border: none; width: 100%; height: 100%; }
    </style>
</head>
<body>
    <iframe title="Saved site" src="${esc}"></iframe>
    <script>
        addEventListener("beforeunload", function (event) {
            event.preventDefault();
            event.returnValue = "";
        });
    </script>
</body>
</html>`;
    return "data:text/html;charset=utf-8," + encodeURIComponent(html);
}

function runData(url) {
    try {
        const dataUrl = toDataUrl(url);
        document.getElementById("dataUrl").value = dataUrl;
        document.getElementById("dataOutput").hidden = false;
        document.getElementById("launchBtn").hidden = true;
        status.textContent = "Your data wrapper is ready. Copy the URL below.";
    } catch (error) {
        status.textContent = error.message;
    }
}

const existing = store.get();
if (existing && dataMode) {
    showSaved(existing);
    runData(existing);
} else if (existing) {
    if (launch(existing)) {
        closeSelf();
    } else {
        embedHere(existing);
    }
}
