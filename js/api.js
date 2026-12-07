
(function () {
  const cfg = String(window.TIE_API_URL || "").trim();

  function endpoint() {
    if (cfg) return cfg;
    try { return String(localStorage.getItem("tie_admin_api") || "").trim(); } catch (e) { return ""; }
  }

  async function request(url, options) {
    if (!url) throw new Error("config.js file eke API URL eka (TIE_API_URL) දාලා නැහැ.");
    let res;
    try { res = await fetch(url, options); }
    catch (e) { throw new Error("Could not reach the server. Check your internet / URL."); }
    let data;
    try { data = await res.json(); }
    catch (e) { throw new Error("Server sent an unexpected reply. Is the Web App deployed with access set to 'Anyone'?"); }
    if (!data.ok) throw new Error(data.error || "Server error");
    return data;
  }

  window.TIE_API = {
    url: cfg,
    endpoint: endpoint,
    get: function (action) {
      return request(endpoint() + "?action=" + encodeURIComponent(action));
    },
    post: function (payload) {
      return request(endpoint(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
    }
  };
})();
