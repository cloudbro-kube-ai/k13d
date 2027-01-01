// Experimental feature flags (#154).
// Secondary features are hidden from the default navigation and can be
// re-enabled from Settings > General > Experimental Features.
// Menu items opt in via data-experimental="<key>"; the DOM structure is
// left untouched so other features (e.g. the command palette, which
// builds its list from .menu-item elements) keep working.
(function () {
    var STORAGE_KEY = 'k13d_experimental_features';
    var FEATURES = ['metrics', 'reports', 'visualization'];

    function loadPrefs() {
        var prefs = {};
        FEATURES.forEach(function (key) { prefs[key] = false; });
        try {
            var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
            FEATURES.forEach(function (key) {
                if (typeof saved[key] === 'boolean') prefs[key] = saved[key];
            });
        } catch (e) { /* corrupted value: fall back to defaults */ }
        return prefs;
    }

    function savePrefs(prefs) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (e) { /* storage unavailable */ }
    }

    function applyPrefs(prefs) {
        FEATURES.forEach(function (key) {
            document.body.classList.toggle('experimental-' + key, !!prefs[key]);
            var toggle = document.getElementById('setting-experimental-' + key);
            if (toggle) {
                toggle.classList.toggle('active', !!prefs[key]);
                toggle.setAttribute('aria-checked', String(!!prefs[key]));
            }
        });
    }

    window.toggleExperimentalFeature = function (key) {
        if (FEATURES.indexOf(key) === -1) return;
        var prefs = loadPrefs();
        prefs[key] = !prefs[key];
        savePrefs(prefs);
        applyPrefs(prefs);
    };

    window.isExperimentalEnabled = function (key) {
        return !!loadPrefs()[key];
    };

    function init() { applyPrefs(loadPrefs()); }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
