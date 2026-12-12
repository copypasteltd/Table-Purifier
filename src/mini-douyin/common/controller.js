"use strict";
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// miniapp/src/controller.js
var controller_exports = {};
__export(controller_exports, {
  createPage: () => createPage
});
module.exports = __toCommonJS(controller_exports);

// miniapp/config.generated.json
var config_generated_default = { apiBaseUrl: "", buildId: "source-0.1.0", ALIPAY: { appId: "", appAlias: "alipay-main", approvedOfficePicker: "", officePickerEvidence: "" }, DOUYIN: { appId: "", appAlias: "douyin-main", approvedOfficePicker: "", officePickerEvidence: "" }, skillReleaseId: "4493fd06-28d7-4c57-b4af-27065515b68e" };

// miniapp/src/platform.js
var provider = "DOUYIN";
var host = provider === "ALIPAY" ? my : tt;
var options = config_generated_default[provider];
var apiBase = config_generated_default.apiBaseUrl;
var invoke = (name, params = {}) => new Promise((resolve, reject) => {
  if (typeof host[name] !== "function") return reject(new Error("\u5F53\u524D\u7248\u672C\u6682\u4E0D\u652F\u6301\u6B64\u64CD\u4F5C\uFF0C\u8BF7\u5347\u7EA7\u5BBF\u4E3B\u540E\u91CD\u8BD5\u3002"));
  host[name](__spreadProps(__spreadValues({}, params), { success: resolve, fail: () => reject(new Error("\u64CD\u4F5C\u672A\u5B8C\u6210\u3002\u53D6\u6D88\u3001\u6743\u9650\u6216\u7F51\u7EDC\u95EE\u9898\u53EF\u5728\u672C\u9875\u91CD\u65B0\u5C1D\u8BD5\u3002")) }));
});
function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : r & 3 | 8).toString(16);
  });
}
function getStored(key) {
  try {
    return provider === "ALIPAY" ? host.getStorageSync({ key }).data : host.getStorageSync(key);
  } catch (e) {
    return null;
  }
}
function readStoredStrict(key) {
  const raw2 = provider === "ALIPAY" ? host.getStorageSync({ key }) : host.getStorageSync(key);
  if (raw2 && typeof raw2 === "object" && raw2.error) {
    const inventory = typeof host.getStorageInfoSync === "function" ? host.getStorageInfoSync() : null;
    if (!(inventory == null ? void 0 : inventory.error) && Array.isArray(inventory == null ? void 0 : inventory.keys) && !inventory.keys.includes(key)) return null;
    throw new Error("\u672C\u673A\u5B58\u50A8\u4E0D\u53EF\u8BFB\u53D6\uFF0C\u5DF2\u505C\u6B62\u65B0\u63D0\u4EA4\u3002");
  }
  const value = provider === "ALIPAY" ? raw2 == null ? void 0 : raw2.data : raw2;
  return value === "" ? null : value != null ? value : null;
}
function store(key, data) {
  if (provider === "ALIPAY") host.setStorageSync({ key, data });
  else host.setStorageSync(key, data);
}
function forget(key) {
  if (provider === "ALIPAY") host.removeStorageSync({ key });
  else host.removeStorageSync(key);
}
function environment() {
  var _a3, _b2, _c, _d;
  const s = host.getSystemInfoSync();
  return {
    provider,
    app_alias: options.appAlias,
    os: /ios/i.test((_a3 = s.platform) != null ? _a3 : s.system) ? "IOS" : "ANDROID",
    host_version: String((_c = (_b2 = s.version) != null ? _b2 : s.appVersion) != null ? _c : "unknown"),
    base_sdk: String((_d = s.SDKVersion) != null ? _d : "unknown"),
    build_id: config_generated_default.buildId
  };
}
async function loginCode() {
  if (provider === "ALIPAY") {
    const r2 = await invoke("getAuthCode", { scopes: ["auth_base"] });
    return r2.authCode;
  }
  const r = await invoke("login", { force: true });
  return r.code;
}
async function request(path2, method, body, token2, key) {
  var _a3, _b2, _c, _d, _e, _f;
  if (!apiBase || !/^https:\/\//.test(apiBase)) throw new Error("\u670D\u52A1\u5730\u5740\u5C1A\u672A\u914D\u7F6E\uFF0C\u8BF7\u8054\u7CFB\u670D\u52A1\u63D0\u4F9B\u65B9\u3002");
  const header = __spreadValues(__spreadValues({ "Content-Type": "application/json" }, token2 ? { Authorization: "Bearer " + token2 } : {}), key ? { "Idempotency-Key": key } : {});
  const response = await invoke("request", __spreadProps(__spreadValues({ url: apiBase + path2, method }, method === "GET" || method === "DELETE" && body == null ? {} : { data: body != null ? body : {} }), { [provider === "ALIPAY" ? "headers" : "header"]: header, timeout: 2e4, dataType: "json" }));
  const status = (_a3 = response.status) != null ? _a3 : response.statusCode;
  let payload = response.data;
  if (typeof payload === "string") try {
    payload = JSON.parse(payload);
  } catch (e) {
    throw new Error("\u670D\u52A1\u54CD\u5E94\u4E0D\u53EF\u7528\u3002");
  }
  if (status < 200 || status >= 300) {
    const error = new Error((_c = (_b2 = payload == null ? void 0 : payload.error) == null ? void 0 : _b2.message) != null ? _c : "\u64CD\u4F5C\u5C1A\u672A\u5B8C\u6210\uFF0C\u8BF7\u5237\u65B0\u5F53\u524D\u72B6\u6001\u3002");
    error.code = (_d = payload == null ? void 0 : payload.error) == null ? void 0 : _d.code;
    error.requestId = payload == null ? void 0 : payload.request_id;
    error.httpStatus = status;
    error.operationId = (_e = payload == null ? void 0 : payload.error) == null ? void 0 : _e.operation_id;
    const versions = (_f = payload == null ? void 0 : payload.error) == null ? void 0 : _f.current_versions;
    if (versions && typeof versions === "object") {
      error.currentVersions = {};
      for (const k of ["version", "session_version", "task_version", "source_set_version", "goal_version", "proposal_version", "plan_version", "result_version", "run_version", "template_version"]) if (Number.isSafeInteger(versions[k]) && versions[k] > 0) error.currentVersions[k] = versions[k];
    }
    throw error;
  }
  if (!payload || typeof payload !== "object" || !Object.prototype.hasOwnProperty.call(payload, "data")) throw new Error("\u670D\u52A1\u672A\u8FD4\u56DE\u53EF\u6838\u5BF9\u7684\u7ED3\u679C\uFF0C\u8BF7\u67E5\u8BE2\u539F\u52A8\u4F5C\u3002");
  return payload.data;
}
async function confirm(title, content, confirmText = "\u7EE7\u7EED") {
  const r = provider === "ALIPAY" ? await invoke("confirm", { title, content, confirmButtonText: confirmText, cancelButtonText: "\u8FD4\u56DE" }) : await invoke("showModal", { title, content, confirmText, cancelText: "\u8FD4\u56DE" });
  return r.confirm === true;
}
function navigate(page, query = {}) {
  const q = Object.entries(query).filter(([, v]) => v !== null && v !== void 0).map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(String(v))).join("&");
  return invoke(["MP01", "MP13", "MP14", "MP15"].includes(page) ? "reLaunch" : "navigateTo", { url: "/pages/" + page + "/index" + (q ? "?" + q : "") });
}
async function chooseImage() {
  var _a3, _b2;
  const r = await invoke("chooseImage", { count: 1, sizeType: ["original"], sourceType: ["album", "camera"] });
  return provider === "ALIPAY" ? { path: (_a3 = r.apFilePaths) == null ? void 0 : _a3[0], name: "\u8D44\u6599\u56FE\u7247.jpg" } : { path: (_b2 = r.tempFilePaths) == null ? void 0 : _b2[0], name: "\u8D44\u6599\u56FE\u7247.jpg" };
}
async function chooseOffice() {
  var _a3;
  if (!options.approvedOfficePicker || !options.officePickerEvidence) throw new Error("\u5F53\u524D\u73AF\u5883\u672A\u5F00\u653E\u529E\u516C\u6587\u4EF6\u9009\u62E9\uFF0C\u53EF\u5148\u7C98\u8D34\u6587\u5B57\u6216\u6DFB\u52A0\u8D44\u6599\u56FE\u7247\u3002");
  if (provider === "ALIPAY" && options.approvedOfficePicker === "chooseFileFromDisk") {
    const r = await invoke("chooseFileFromDisk", {});
    return { path: r.apFilePath, name: (_a3 = r.fileName) != null ? _a3 : "\u89C4\u8303\u6587\u4EF6" };
  }
  throw new Error("\u6B64\u6784\u5EFA\u672A\u63D0\u4F9B\u5DF2\u6838\u9A8C\u7684\u529E\u516C\u6587\u4EF6\u5165\u53E3\u3002");
}
async function fileBytes(path2) {
  var _a3;
  const fs = (_a3 = host.getFileSystemManager) == null ? void 0 : _a3.call(host);
  if (!fs) throw new Error("\u5F53\u524D\u7248\u672C\u6682\u4E0D\u80FD\u8BFB\u53D6\u6587\u4EF6\u6458\u8981\uFF0C\u8BF7\u4F7F\u7528\u7C98\u8D34\u6587\u5B57\u5165\u53E3\u3002");
  return new Promise((resolve, reject) => fs.readFile({ filePath: path2, success: (r) => resolve(new Uint8Array(r.data)), fail: () => reject(new Error("\u6587\u4EF6\u8BFB\u53D6\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002")) }));
}
async function upload(path2, grant) {
  var _a3;
  const r = await invoke("uploadFile", __spreadProps(__spreadValues({
    url: grant.limited_upload_target,
    filePath: path2,
    [provider === "ALIPAY" ? "fileName" : "name"]: "file"
  }, provider === "ALIPAY" ? { fileType: "image" } : {}), {
    [provider === "ALIPAY" ? "headers" : "header"]: { Authorization: "Bearer " + grant.upload_token }
  }));
  const status = (_a3 = r.status) != null ? _a3 : r.statusCode;
  if (status !== 200) throw new Error("\u539F\u6587\u4EF6\u63A5\u6536\u7ED3\u679C\u5F85\u6838\u5BF9\uFF0C\u8BF7\u67E5\u8BE2\u539F\u4E0A\u4F20\u56DE\u6267\uFF0C\u4E0D\u8981\u53E6\u5EFA\u4E0A\u4F20\u3002");
  return typeof r.data === "string" ? JSON.parse(r.data) : r.data;
}
async function pay(payload) {
  if (payload.query_required) return;
  if (provider === "ALIPAY") {
    await invoke("tradePay", { tradeNO: payload.tradeNO });
    return;
  }
  if (payload.mode !== "DOUYIN_GENERAL_TRADE") throw new Error("\u5F53\u524D\u5E73\u53F0\u6536\u94F6\u53C2\u6570\u4E0D\u53EF\u7528\u3002");
  const r = await invoke("requestOrder", { data: payload.data, byteAuthorization: payload.byteAuthorization });
  if (!r.orderId) throw new Error("\u5E73\u53F0\u672A\u8FD4\u56DE\u539F\u8BA2\u5355\u53F7\uFF0C\u8BF7\u67E5\u8BE2\u4ED8\u6B3E\u72B6\u6001\u3002");
  await invoke("getOrderPayment", { orderId: r.orderId });
}
async function fetchFile(url) {
  var _a3, _b2;
  const r = await invoke("downloadFile", { url });
  const status = (_a3 = r.status) != null ? _a3 : r.statusCode;
  if (status !== 200) throw new Error("\u9886\u53D6\u94FE\u63A5\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u9886\u53D6\u3002");
  return (_b2 = r.apFilePath) != null ? _b2 : r.tempFilePath;
}
async function openFile(path2) {
  return invoke("openDocument", provider === "ALIPAY" ? { filePath: path2, fileType: "xlsx" } : { filePath: path2, showMenu: true });
}
function copyFileLink(url) {
  return provider === "ALIPAY" ? invoke("setClipboard", { text: url }) : invoke("setClipboardData", { data: url });
}

// miniapp/src/sha256.js
var K = [1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298];
var R = (x, n) => x >>> n | x << 32 - n;
function sha256(bytes) {
  const size = Math.ceil((bytes.length + 9) / 64) * 64, b = new Uint8Array(size);
  b.set(bytes);
  b[bytes.length] = 128;
  const dv = new DataView(b.buffer), bits = bytes.length * 8;
  dv.setUint32(size - 8, Math.floor(bits / 4294967296));
  dv.setUint32(size - 4, bits >>> 0);
  const h = [1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225], w = new Uint32Array(64);
  for (let o = 0; o < size; o += 64) {
    for (let j2 = 0; j2 < 16; j2++) w[j2] = dv.getUint32(o + j2 * 4);
    for (let j2 = 16; j2 < 64; j2++) w[j2] = w[j2 - 16] + (R(w[j2 - 15], 7) ^ R(w[j2 - 15], 18) ^ w[j2 - 15] >>> 3) + w[j2 - 7] + (R(w[j2 - 2], 17) ^ R(w[j2 - 2], 19) ^ w[j2 - 2] >>> 10) >>> 0;
    let [a, c, d, e, f, g, i, j] = h;
    for (let t = 0; t < 64; t++) {
      const p = j + (R(f, 6) ^ R(f, 11) ^ R(f, 25)) + (f & g ^ ~f & i) + K[t] + w[t] >>> 0, q = (R(a, 2) ^ R(a, 13) ^ R(a, 22)) + (a & c ^ a & d ^ c & d) >>> 0;
      j = i;
      i = g;
      g = f;
      f = e + p >>> 0;
      e = d;
      d = c;
      c = a;
      a = p + q >>> 0;
    }
    [a, c, d, e, f, g, i, j].forEach((v, n) => h[n] = h[n] + v >>> 0);
  }
  return h.map((n) => n.toString(16).padStart(8, "0")).join("");
}

// miniapp/src/journal.js
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var HASH = /^[a-f0-9]{64}$/;
var states = ["UNKNOWN", "COMMITTED", "RETIRED", "CANCELED", "NOT_OBSERVED", "BUSY", "LEGACY_UNAVAILABLE", "ORDER_REFERENCE"];
function utf8(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) {
    let p = text.charCodeAt(i);
    if (p >= 55296 && p <= 56319) {
      const q = text.charCodeAt(++i);
      if (!(q >= 56320 && q <= 57343)) throw new Error("\u8F93\u5165\u5305\u542B\u65E0\u6548\u5B57\u7B26\u3002");
      p = 65536 + (p - 55296 << 10) + (q - 56320);
    } else if (p >= 56320 && p <= 57343) throw new Error("\u8F93\u5165\u5305\u542B\u65E0\u6548\u5B57\u7B26\u3002");
    if (p < 128) out.push(p);
    else if (p < 2048) out.push(192 | p >> 6, 128 | p & 63);
    else if (p < 65536) out.push(224 | p >> 12, 128 | p >> 6 & 63, 128 | p & 63);
    else out.push(240 | p >> 18, 128 | p >> 12 & 63, 128 | p >> 6 & 63, 128 | p & 63);
  }
  return new Uint8Array(out);
}
function canonical(value) {
  if (value === null) return "null";
  if (typeof value === "string") {
    utf8(value);
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("\u6570\u503C\u5FC5\u987B\u4E3A\u5B89\u5168\u6574\u6570\uFF0C\u7CBE\u786E\u5C0F\u6570\u8BF7\u4F7F\u7528\u6587\u5B57\u3002");
    return Object.is(value, -0) ? "0" : String(value);
  }
  if (Array.isArray(value)) return "[" + Array.from(value, canonical).join(",") + "]";
  if (value && typeof value === "object") {
    const compare = (a, b) => {
      const aa = Array.from(a), bb = Array.from(b);
      for (let i = 0; i < Math.min(aa.length, bb.length); i++) {
        const d = aa[i].codePointAt(0) - bb[i].codePointAt(0);
        if (d) return d;
      }
      return aa.length - bb.length;
    };
    return "{" + Object.keys(value).sort(compare).map((k) => canonical(k) + ":" + canonical(value[k])).join(",") + "}";
  }
  throw new Error("\u63D0\u4EA4\u5185\u5BB9\u4E0D\u662F\u6709\u6548JSON\u3002");
}
var digestText = (text) => sha256(utf8(text));
var requestDigest = (method, path2, body, key) => digestText("P07-INTENT-1\n" + key + "\n" + method + "\n" + path2 + "\n" + canonical(body != null ? body : null));
function safeRequestPath(path2) {
  if (typeof path2 !== "string" || path2.length > 1400 || path2.includes("%") || path2.includes("..") || path2.includes("#") || path2.includes("\\")) return false;
  const parts = path2.split("?");
  if (parts.length > 2 || !/^\/(v1\/p07|transport\/v1)\//.test(path2)) return false;
  const staticParts = /* @__PURE__ */ new Set(["v1", "p07", "transport", "tasks", "agent-sessions", "close", "sources", "standard", "upload-sessions", "uploads", "resume", "abandon", "complete", "preflight", "confirmations", "schema-adoptions", "schema-proposal", "revisions", "quotes", "orders", "checkout", "reconfirm", "runs", "cancel", "decision-previews", "bulk-decision-previews", "bulk-decisions", "issue-review-previews", "issue-reviews", "decisions", "artifacts", "download-link", "export-attempts", "private-templates", "copies", "versions", "privacy", "consents", "data-deletion-requests", "support", "tickets", "rework-sessions", "correction-sessions", "corrections", "retry", "refund-requests"]);
  if (!parts[0].split("/").slice(1).every((s) => staticParts.has(s) || UUID.test(s))) return false;
  return !parts[1] || parts[1].split("&").every((q) => /^expected_(?:task|template)_version=[1-9][0-9]{0,15}$/.test(q));
}
function journalContext(owner, provider2, alias, base) {
  if (!UUID.test(owner) || !["ALIPAY", "DOUYIN"].includes(provider2)) throw new Error("\u7F3A\u5C11\u5DF2\u6838\u5B9E\u7684\u5F53\u524D\u8D26\u53F7\uFF0C\u4E0D\u80FD\u63D0\u4EA4\u3002");
  return digestText(provider2 + "|" + alias + "|" + base + "|" + owner);
}
function validateEntry(raw2, scope2, owner) {
  if (!raw2 || raw2.protocol !== "P07-REQUEST-JOURNAL-1" || raw2.scope !== scope2 || raw2.owner_id !== owner || !UUID.test(raw2.key) || !HASH.test(raw2.intent_sha256) || !["POST", "DELETE"].includes(raw2.method) || !safeRequestPath(raw2.path) || !Number.isSafeInteger(raw2.created_at) || raw2.created_at < 0 || !states.includes(raw2.status)) return null;
  const keys = ["protocol", "scope", "owner_id", "key", "intent_sha256", "method", "path", "created_at", "status"];
  if (Object.keys(raw2).some((k) => !keys.includes(k))) return null;
  return Object.fromEntries(keys.map((k) => [k, raw2[k]]));
}
function createJournal(storage, scope2, owner) {
  const name = "p07-request-" + scope2;
  const current = () => {
    const raw2 = storage.get(name);
    if (raw2 === null || raw2 === void 0) return null;
    const parsed = validateEntry(raw2, scope2, owner);
    if (!parsed) {
      const e = new Error("\u672C\u673A\u539F\u8BF7\u6C42\u51ED\u636E\u5F02\u5E38\uFF0C\u5DF2\u505C\u6B62\u65B0\u63D0\u4EA4\u3002\u8BF7\u5728\u539F\u8D26\u53F7\u6838\u5BF9\u4EFB\u52A1\u4E0E\u8BA2\u5355\u540E\u8054\u7CFB\u552E\u540E\u3002");
      e.code = "RECOVERY_STORAGE_INVALID";
      throw e;
    }
    return parsed;
  };
  return {
    current,
    begin(method, path2, body, key) {
      if (current()) {
        const e = new Error("\u4E0A\u6B21\u63D0\u4EA4\u7ED3\u679C\u5C1A\u672A\u6838\u5BF9\u3002\u8BF7\u5148\u67E5\u8BE2\u539F\u52A8\u4F5C\uFF0C\u4E0D\u8981\u91CD\u590D\u63D0\u4EA4\u3002");
        e.code = "RECOVERY_REQUIRED";
        throw e;
      }
      if (!UUID.test(key) || !safeRequestPath(path2)) throw new Error("\u8BF7\u6C42\u6807\u8BC6\u6216\u8DEF\u5F84\u65E0\u6548\uFF0C\u672A\u53D1\u9001\u3002");
      const entry = { protocol: "P07-REQUEST-JOURNAL-1", scope: scope2, owner_id: owner, key, intent_sha256: requestDigest(method, path2, body, key), method, path: path2, created_at: Date.now(), status: "UNKNOWN" };
      storage.set(name, entry);
      const observed = validateEntry(storage.get(name), scope2, owner);
      if (!observed || canonical(observed) !== canonical(entry)) throw new Error("\u539F\u8BF7\u6C42\u51ED\u636E\u672A\u53EF\u9760\u4FDD\u5B58\uFF0C\u672A\u53D1\u9001\u3002");
      return entry;
    },
    mark(status) {
      const old = current();
      if (!old || !states.includes(status)) throw new Error("\u539F\u8BF7\u6C42\u51ED\u636E\u4E0D\u53EF\u66F4\u65B0\u3002");
      const expected = __spreadProps(__spreadValues({}, old), { status });
      storage.set(name, expected);
      const observed = current();
      if (!observed || canonical(observed) !== canonical(expected)) throw new Error("\u539F\u8BF7\u6C42\u6838\u5BF9\u7ED3\u679C\u5C1A\u672A\u53EF\u9760\u4FDD\u5B58\u3002");
      return observed;
    },
    clear() {
      storage.remove(name);
      if (storage.get(name) !== void 0 && storage.get(name) !== null) throw new Error("\u539F\u8BF7\u6C42\u51ED\u636E\u5C1A\u672A\u79FB\u9664\uFF0C\u4E0D\u80FD\u65B0\u63D0\u4EA4\u3002");
    }
  };
}

// miniapp/src/upload-queue.js
var UUID2 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var HASH2 = /^[a-f0-9]{64}$/;
var PHASES = ["UNKNOWN", "ISSUED", "BUSY", "RECEIVED", "COMPLETED", "LINKED", "REMOVED", "ABANDONED", "CLOSED", "CORRUPT", "EXPIRED"];
var KEYS = ["upload_id", "task_id", "session_id", "role", "expected_bytes", "expected_sha256", "mime", "phase", "source_id", "complete_key", "link_key", "resume_key", "abandon_key"];
var fail = (message) => {
  const e = new Error(message);
  e.code = "UPLOAD_RECOVERY_INVALID";
  throw e;
};
function validateUploadItem(raw2) {
  if (!raw2 || typeof raw2 !== "object" || Object.keys(raw2).some((k) => !KEYS.includes(k)) || KEYS.some((k) => !Object.prototype.hasOwnProperty.call(raw2, k))) return null;
  if (!["upload_id", "task_id", "session_id", "complete_key", "link_key", "resume_key", "abandon_key"].every((k) => UUID2.test(raw2[k])) || !["SOURCE", "TEMPLATE"].includes(raw2.role) || !Number.isSafeInteger(raw2.expected_bytes) || raw2.expected_bytes < 1 || raw2.expected_bytes > (raw2.role === "TEMPLATE" ? 5e6 : 2e7) || !HASH2.test(raw2.expected_sha256) || typeof raw2.mime !== "string" || raw2.mime.length > 200 || !PHASES.includes(raw2.phase) || !(raw2.source_id === null || UUID2.test(raw2.source_id))) return null;
  return Object.fromEntries(KEYS.map((k) => [k, raw2[k]]));
}
function validateReceipt(raw2, expected) {
  if ((raw2 == null ? void 0 : raw2.protocol) !== "P07-UPLOAD-RECEIPT-1" || !["ISSUED", "BUSY", "RECEIVED", "COMPLETED", "ABANDONED", "CLOSED", "CORRUPT", "EXPIRED"].includes(raw2.status) || !UUID2.test(raw2.upload_id) || !UUID2.test(raw2.task_id) || !UUID2.test(raw2.session_id) || !["SOURCE", "TEMPLATE"].includes(raw2.role) || !Number.isSafeInteger(raw2.expected_bytes) || raw2.expected_bytes <= 0 || raw2.expected_bytes > (raw2.role === "TEMPLATE" ? 5e6 : 2e7) || !HASH2.test(raw2.expected_sha256) || typeof raw2.mime !== "string" || raw2.mime.length > 200 || !["linked", "removed", "editable", "can_resume", "can_complete"].every((k) => typeof raw2[k] === "boolean") || !(raw2.source_id === null || UUID2.test(raw2.source_id)) || !Number.isFinite(Date.parse(raw2.expires_at))) fail("\u539F\u4E0A\u4F20\u56DE\u6267\u4E0D\u53EF\u6838\u5BF9\uFF0C\u672A\u6062\u590D\u6587\u4EF6\u3002");
  if (expected) {
    for (const k of ["upload_id", "task_id", "session_id", "role", "expected_bytes", "expected_sha256", "mime"]) if (raw2[k] !== expected[k]) fail("\u539F\u4E0A\u4F20\u8EAB\u4EFD\u3001\u89D2\u8272\u6216\u8BA1\u91CF\u4E0D\u540C\uFF0C\u672A\u6062\u590D\u6587\u4EF6\u3002");
  }
  if ((raw2.can_resume || raw2.can_complete) && !raw2.editable || raw2.linked && raw2.removed || !raw2.mime.length || !Number.isFinite(Date.parse(raw2.observed_at)) || raw2.status === "COMPLETED" && !raw2.source_id || raw2.can_complete && raw2.status !== "RECEIVED" || raw2.can_resume && raw2.status !== "ISSUED" || (raw2.linked || raw2.removed) && raw2.status !== "COMPLETED") fail("\u539F\u4E0A\u4F20\u72B6\u6001\u4E0E\u6062\u590D\u6743\u9650\u4E0D\u4E00\u81F4\u3002");
  return raw2;
}
function createUploadQueue(storage, scope2, owner, uuid3) {
  const name = "p07-uploads-" + scope2;
  function read() {
    const raw2 = storage.get(name);
    if (raw2 == null) return [];
    if (raw2.protocol !== "P07-UPLOAD-QUEUE-1" || raw2.scope !== scope2 || raw2.owner_id !== owner || !Array.isArray(raw2.items) || raw2.items.length > 32 || Object.keys(raw2).some((k) => !["protocol", "scope", "owner_id", "items"].includes(k))) fail("\u672C\u673A\u9010\u6587\u4EF6\u51ED\u636E\u5F02\u5E38\uFF0C\u8BF7\u6838\u5BF9\u539F\u4EFB\u52A1\u540E\u8054\u7CFB\u552E\u540E\uFF0C\u4E0D\u8981\u53E6\u5EFA\u4E0A\u4F20\u3002");
    const items = raw2.items.map(validateUploadItem);
    if (items.some((x) => !x) || new Set(items.map((x) => x.upload_id)).size !== items.length) fail("\u672C\u673A\u9010\u6587\u4EF6\u51ED\u636E\u4E0D\u5B8C\u6574\u3002");
    return items;
  }
  function save(items) {
    const value = { protocol: "P07-UPLOAD-QUEUE-1", scope: scope2, owner_id: owner, items };
    storage.set(name, value);
    if (JSON.stringify(storage.get(name)) !== JSON.stringify(value)) fail("\u6587\u4EF6\u6062\u590D\u51ED\u636E\u672A\u53EF\u9760\u4FDD\u5B58\u3002");
    return items;
  }
  function put(identity, phase, source = null) {
    var _a3, _b2, _c, _d;
    const rows = read(), old = rows.find((x) => x.upload_id === identity.upload_id);
    if (old) {
      for (const k of ["task_id", "session_id", "role", "expected_bytes", "expected_sha256", "mime"]) if (identity[k] !== old[k]) fail("\u540C\u4E00upload\u7684\u8EAB\u4EFD\u6216\u8BA1\u91CF\u88AB\u6539\u53D8\u3002");
    }
    if ((old == null ? void 0 : old.source_id) && source !== old.source_id && phase !== "CLOSED") fail("\u539Fupload\u7684source\u5173\u8054\u4E0D\u80FD\u6539\u53D8\u3002");
    const item = validateUploadItem(__spreadProps(__spreadValues({}, identity), { phase, source_id: source, complete_key: (_a3 = old == null ? void 0 : old.complete_key) != null ? _a3 : uuid3(), link_key: (_b2 = old == null ? void 0 : old.link_key) != null ? _b2 : uuid3(), resume_key: (_c = old == null ? void 0 : old.resume_key) != null ? _c : uuid3(), abandon_key: (_d = old == null ? void 0 : old.abandon_key) != null ? _d : uuid3() }));
    if (!item) fail("\u6587\u4EF6\u6062\u590D\u51ED\u636E\u4E0D\u53EF\u4FDD\u5B58\u3002");
    let next = rows.filter((x) => x.upload_id !== item.upload_id);
    if (next.length >= 32) next = next.filter((x) => !["LINKED", "REMOVED", "ABANDONED", "CLOSED"].includes(x.phase));
    if (next.length >= 32) fail("\u5F85\u6838\u5BF9\u6587\u4EF6\u8FC7\u591A\uFF0C\u8BF7\u5148\u6838\u5BF9\u65E7\u4E0A\u4F20\u3002");
    next.push(item);
    save(next);
    return item;
  }
  return {
    list: read,
    get(id) {
      var _a3;
      return (_a3 = read().find((x) => x.upload_id === id)) != null ? _a3 : null;
    },
    register(identity) {
      return put(identity, "UNKNOWN");
    },
    observe(receipt) {
      validateReceipt(receipt, this.get(receipt.upload_id));
      return put({ upload_id: receipt.upload_id, task_id: receipt.task_id, session_id: receipt.session_id, role: receipt.role, expected_bytes: receipt.expected_bytes, expected_sha256: receipt.expected_sha256, mime: receipt.mime }, receipt.status === "COMPLETED" ? receipt.removed ? "REMOVED" : receipt.linked ? "LINKED" : "COMPLETED" : receipt.status, receipt.source_id);
    },
    markUnknown(id) {
      const item = this.get(id);
      if (!item) fail("\u7F3A\u5C11\u539F\u4E0A\u4F20\u51ED\u636E\u3002");
      return put(Object.fromEntries(Object.entries(item).filter(([k]) => !["phase", "source_id", "complete_key", "link_key", "resume_key", "abandon_key"].includes(k))), "UNKNOWN", item.source_id);
    },
    rotate(id, action) {
      if (!["resume", "abandon", "complete", "link"].includes(action)) fail("\u6062\u590D\u64CD\u4F5C\u65E0\u6548\u3002");
      const rows = read(), item = rows.find((x) => x.upload_id === id);
      if (!item) fail("\u7F3A\u5C11\u539F\u4E0A\u4F20\u51ED\u636E\u3002");
      item[action + "_key"] = uuid3();
      save(rows);
      return item[action + "_key"];
    }
  };
}
function uploadRows(items, receipts = []) {
  const labels4 = { UNKNOWN: "\u56DE\u6267\u5F85\u6838\u5BF9", ISSUED: "\u672A\u5B8C\u6574\u63A5\u6536", BUSY: "\u4ECD\u5728\u4F20\u8F93", RECEIVED: "\u5DF2\u63A5\u6536\uFF0C\u5F85\u5B8C\u6210", COMPLETED: "\u6587\u4EF6\u5B8C\u6210\uFF0C\u5F85\u52A0\u5165\u672C\u6B21\u8303\u56F4", LINKED: "\u5DF2\u52A0\u5165\u672C\u6B21\u8303\u56F4", REMOVED: "\u5DF2\u660E\u786E\u79FB\u9664", ABANDONED: "\u5DF2\u653E\u5F03\u4E0A\u4F20", CLOSED: "\u539F\u73AF\u5883\u5DF2\u5173\u95ED", CORRUPT: "\u539F\u4EF6\u7F3A\u5931\u6216\u635F\u574F", EXPIRED: "\u539F\u4E0A\u4F20\u5DF2\u5230\u671F" };
  return items.map((item) => {
    const receipt = receipts.find((r) => r.upload_id === item.upload_id);
    return { upload_id: item.upload_id, role: item.role, phase: item.phase, title: (item.role === "TEMPLATE" ? "\u89C4\u8303" : "\u8D44\u6599") + " \xB7 " + item.upload_id.slice(-6), detail: labels4[item.phase] + " \xB7 " + item.expected_bytes + " \u5B57\u8282", canResume: !!(receipt == null ? void 0 : receipt.can_resume), canComplete: !!(receipt == null ? void 0 : receipt.can_complete), canLink: (receipt == null ? void 0 : receipt.status) === "COMPLETED" && receipt.editable && !receipt.linked && !receipt.removed, canAbandon: !!(receipt == null ? void 0 : receipt.editable) && receipt.source_id === null && !["COMPLETED", "ABANDONED", "CLOSED", "BUSY"].includes(receipt.status) };
  });
}

// miniapp/src/client.js
var UUID3 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var service = digestText(provider + "|" + options.appAlias + "|" + apiBase);
var loginKey = "p07-login-" + service;
var authKey = "p07-auth-required-" + service;
var savedLogin = getStored(loginKey);
var savedBlock = getStored(authKey);
var state = { session: null, task: null, draftGoal: "", draftMode: "DISCOVER", proposal: null, confirmation: null, quote: null, order: null, run: null, resultSchema: null, resultVersion: null, selectedIssue: null, selectedTemplate: null, selectedPrivateVersion: null, privateApplied: null, capability: null, consent: null, reworkSession: null, reworkForRun: null, accountId: null, authRequired: !!savedBlock, accountChanged: false, recoveryResult: null, uploadReceipts: [] };
var token = savedLogin && typeof savedLogin.token === "string" && /^[a-f0-9]{64}$/.test(savedLogin.token) ? savedLogin.token : null;
var _a;
var expires = (_a = savedLogin == null ? void 0 : savedLogin.expires) != null ? _a : null;
var _a2, _b;
var expectedOwner = (_b = (_a2 = savedLogin == null ? void 0 : savedLogin.owner_id) != null ? _a2 : savedBlock == null ? void 0 : savedBlock.owner_id) != null ? _b : null;
var verified = false;
var loginPromise = null;
var scope = null;
var journal = null;
var uploadQueue = null;
var identityEpoch = 0;
function fault(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}
function resetMemory() {
  for (const k of ["session", "task", "proposal", "confirmation", "quote", "order", "run", "resultSchema", "resultVersion", "selectedIssue", "selectedTemplate", "selectedPrivateVersion", "privateApplied", "capability", "consent", "reworkSession", "reworkForRun", "recoveryResult"]) state[k] = null;
  state.draftGoal = "";
  state.draftMode = "DISCOVER";
  state.correction = false;
  state.uploadReceipts = [];
}
function expire() {
  var _a3, _b2;
  identityEpoch++;
  token = null;
  verified = false;
  state.authRequired = true;
  forget(loginKey);
  store(authKey, { owner_id: (_b2 = (_a3 = state.accountId) != null ? _a3 : expectedOwner) != null ? _b2 : null });
}
async function raw(path2, method = "GET", body, key) {
  const epoch = identityEpoch;
  try {
    const result = await request(path2, method, body, token, key);
    if (epoch !== identityEpoch) throw fault("AUTH_CONTEXT_CHANGED", "\u8D26\u53F7\u4E0A\u4E0B\u6587\u5DF2\u53D8\u5316\uFF0C\u8FDF\u5230\u54CD\u5E94\u4E0D\u4F1A\u5E94\u7528\u5230\u5F53\u524D\u8D26\u53F7\u3002");
    return result;
  } catch (e) {
    if (epoch === identityEpoch && e.code === "AUTH_REQUIRED") expire();
    throw e;
  }
}
async function bindAccount() {
  const context = await raw("/transport/v1/auth/context");
  if (!UUID3.test(context == null ? void 0 : context.account_id) || context.provider !== provider || context.app_alias !== options.appAlias) throw fault("AUTH_CONTEXT_INVALID", "\u5F53\u524D\u8D26\u53F7\u4E0A\u4E0B\u6587\u4E0D\u53EF\u6838\u5BF9\uFF0C\u5DF2\u505C\u6B62\u65B0\u63D0\u4EA4\u3002");
  const changed = !!expectedOwner && expectedOwner !== context.account_id || !!state.accountId && state.accountId !== context.account_id;
  if (changed) {
    identityEpoch++;
    resetMemory();
    state.accountChanged = true;
  }
  state.accountId = context.account_id;
  state.consent = UUID3.test(context.process_consent_id) ? context.process_consent_id : null;
  expectedOwner = context.account_id;
  scope = journalContext(context.account_id, provider, options.appAlias, apiBase);
  journal = createJournal({ get: readStoredStrict, set: store, remove: forget }, scope, context.account_id);
  uploadQueue = createUploadQueue({ get: readStoredStrict, set: store, remove: forget }, scope, context.account_id, uuid);
  verified = true;
  store(loginKey, { token, expires, owner_id: context.account_id });
  return context;
}
async function authenticate() {
  if (state.authRequired) throw fault("AUTH_REQUIRED", "\u767B\u5F55\u5DF2\u5931\u6548\u3002\u8BF7\u660E\u786E\u91CD\u65B0\u6388\u6743\uFF0C\u518D\u67E5\u8BE2\u539F\u52A8\u4F5C\uFF1B\u4E0D\u4F1A\u81EA\u52A8\u91CD\u53D1\u3002");
  if (token && expires && (!Number.isFinite(Date.parse(expires)) || Date.parse(expires) <= Date.now())) {
    expire();
    throw fault("AUTH_REQUIRED", "\u767B\u5F55\u5DF2\u5230\u671F\uFF0C\u8BF7\u91CD\u65B0\u6388\u6743\u540E\u6838\u5BF9\u539F\u52A8\u4F5C\u3002");
  }
  if (verified && token) return;
  if (!loginPromise) loginPromise = (async () => {
    const generation = identityEpoch;
    if (!token) {
      const code = await loginCode(), key = uuid(), r = await request("/v1/p07/auth/platform-sessions", "POST", { provider, app_alias: options.appAlias, one_time_code: code }, null, key);
      if (!/^[a-f0-9]{64}$/.test(r == null ? void 0 : r.session_token) || !UUID3.test(r.account_id) || !Number.isFinite(Date.parse(r.expires_at))) throw fault("AUTH_CONTEXT_INVALID", "\u5E73\u53F0\u767B\u5F55\u56DE\u6267\u4E0D\u53EF\u6838\u5BF9\u3002");
      if (generation !== identityEpoch) throw fault("AUTH_CONTEXT_CHANGED", "\u767B\u5F55\u6D41\u7A0B\u5DF2\u4EA4\u63A5\uFF0C\u65E7\u6388\u6743\u7ED3\u679C\u4E0D\u4F1A\u7528\u4E8E\u5F53\u524D\u8D26\u53F7\u3002");
      token = r.session_token;
      expires = r.expires_at;
    }
    await bindAccount();
  })().finally(() => {
    loginPromise = null;
  });
  await loginPromise;
}
async function reauthenticate() {
  identityEpoch++;
  state.accountChanged = false;
  state.authRequired = false;
  forget(authKey);
  token = null;
  verified = false;
  try {
    await authenticate();
  } catch (e) {
    expire();
    throw e;
  }
  return { changed: state.accountChanged };
}
var currentKey = () => scope ? "p07-current-" + scope : null;
function safeIds(raw2) {
  if (!raw2 || raw2.protocol !== "P07-CURRENT-1" || raw2.scope !== scope || raw2.owner_id !== state.accountId) return {};
  const result = {};
  for (const k of ["session", "task", "run", "order", "reworkSession", "reworkForRun"]) if (UUID3.test(raw2[k])) result[k] = raw2[k];
  if (raw2.purpose === "PLATFORM_CORRECTION") result.purpose = raw2.purpose;
  return result;
}
function saveIds(ids) {
  if (!scope) return;
  const expected = __spreadValues({ protocol: "P07-CURRENT-1", scope, owner_id: state.accountId }, ids);
  store(currentKey(), expected);
  const observed = readStoredStrict(currentKey());
  if (JSON.stringify(observed) !== JSON.stringify(expected)) throw fault("RECOVERY_STORAGE_INVALID", "\u5F53\u524D\u8D44\u6E90\u5F15\u7528\u672A\u53EF\u9760\u4FDD\u5B58\uFF0C\u8BF7\u5148\u6838\u5BF9\u539F\u52A8\u4F5C\u3002");
}
function responseRefs(path2, body, result) {
  var _a3, _b2, _c, _d, _e, _f;
  const old = safeIds(getStored(currentKey())), ids = __spreadValues({}, old);
  for (const row of [body, result]) if (row && typeof row === "object") {
    for (const [from, to] of [["session_id", "session"], ["agent_session_id", "session"], ["new_session_id", "session"], ["task_id", "task"], ["run_id", "run"], ["order_id", "order"]]) if (UUID3.test(row[from])) ids[to] = row[from];
  }
  if (path2.endsWith("/rework-sessions") || path2.endsWith("/bulk-decision-previews") || path2.endsWith("/issue-review-previews")) {
    ids.session = old.session;
    ids.reworkSession = (_a3 = result.new_session_id) != null ? _a3 : result.session_id;
    ids.reworkForRun = path2.split("/").at(-2);
  }
  if (path2.endsWith("/agent-sessions") || path2.endsWith("/correction-sessions") || path2.endsWith("/decisions") || path2.endsWith("/bulk-decisions") || path2.endsWith("/issue-reviews")) {
    delete ids.task;
    delete ids.run;
    delete ids.order;
    if (path2.endsWith("/correction-sessions")) ids.purpose = "PLATFORM_CORRECTION";
  }
  if (UUID3.test(result == null ? void 0 : result.upload_id) && path2.endsWith("/upload-sessions")) {
    const task = path2.split("/").at(-2), session = (_c = (_b2 = state.session) == null ? void 0 : _b2.session_id) != null ? _c : old.session;
    if (!UUID3.test(task) || !UUID3.test(session) || !body || ((_d = result.limits) == null ? void 0 : _d.sha256) !== body.sha256 || ((_e = result.limits) == null ? void 0 : _e.bytes) !== body.bytes || ((_f = result.limits) == null ? void 0 : _f.mime) !== body.mime) throw fault("UPLOAD_RECOVERY_INVALID", "\u4E0A\u4F20\u8BB8\u53EF\u4E0E\u539F\u8BF7\u6C42\u4E0D\u7B26\uFF0C\u672A\u53D1\u9001\u6587\u4EF6\u3002");
    uploadQueue.register({ upload_id: result.upload_id, task_id: task, session_id: session, role: body.role, expected_bytes: body.bytes, expected_sha256: body.sha256, mime: body.mime });
  }
  if (UUID3.test(result == null ? void 0 : result.deletion_request_id)) rememberDeletion(result);
  saveIds(ids);
}
async function send(path2, method = "GET", body, key) {
  await authenticate();
  if (method === "GET") return raw(path2, method, body);
  const originalJournal = journal, entry = originalJournal.begin(method, path2, body, key != null ? key : uuid());
  let result;
  try {
    result = await raw(path2, method, body, entry.key);
  } catch (e) {
    const ambiguous = ["IDEMPOTENCY_CONFLICT", "IDEMPOTENCY_EXPIRED", "AUTH_REQUIRED", "REQUEST_CANCELED"];
    if (!path2.endsWith("/checkout") && Number.isInteger(e.httpStatus) && e.httpStatus >= 400 && e.httpStatus < 500 && ![408].includes(e.httpStatus) && !ambiguous.includes(e.code)) originalJournal.clear();
    throw e;
  }
  responseRefs(path2, body, result);
  originalJournal.clear();
  return result;
}
async function api(path2, method = "GET", body, key, publicCall = false) {
  if (publicCall) return request("/v1/p07" + path2, method, body, null, null);
  return send("/v1/p07" + path2, method, body, key);
}
function remember() {
  var _a3;
  if (!scope || (journal == null ? void 0 : journal.current())) return;
  const ids = { purpose: state.correction ? "PLATFORM_CORRECTION" : null };
  for (const [from, to] of [["session", "session"], ["task", "task"], ["run", "run"], ["order", "order"], ["reworkSession", "reworkSession"]]) {
    const id = (_a3 = state[from]) == null ? void 0 : _a3[from === "reworkSession" ? "session_id" : from + "_id"];
    if (UUID3.test(id)) ids[to] = id;
  }
  if (UUID3.test(state.reworkForRun)) ids.reworkForRun = state.reworkForRun;
  saveIds(ids);
}
async function restore() {
  var _a3;
  await authenticate();
  await bindAccount();
  const ids = safeIds(getStored(currentKey()));
  state.correction = ids.purpose === "PLATFORM_CORRECTION";
  if (journal.current()) return;
  if (ids.session) {
    state.session = await api("/agent-sessions/" + ids.session);
    if (state.session.required_input_mode === "PROVIDED") state.draftMode = "PROVIDED";
  }
  if (ids.task) state.task = await api("/tasks/" + ids.task);
  if (ids.run) state.run = await api("/runs/" + ids.run);
  if (ids.order) state.order = await api("/orders/" + ids.order);
  if (ids.reworkSession) {
    state.reworkSession = await api("/agent-sessions/" + ids.reworkSession);
    state.reworkForRun = (_a3 = ids.reworkForRun) != null ? _a3 : null;
  }
}
async function refreshTask() {
  if (state.task) state.task = await api("/tasks/" + state.task.task_id);
  return state.task;
}
async function readPlan() {
  return send("/transport/v1/tasks/" + state.task.task_id + "/plan");
}
async function orderContext(id) {
  return send("/transport/v1/orders/" + id + "/context");
}
async function resultSchema() {
  const r = await send("/transport/v1/runs/" + state.run.run_id + "/schema?result_version=" + state.run.result_version);
  state.resultSchema = r.schema;
  return r.schema;
}
async function prepareRework(id, key, clientRequestId, skillReleaseId) {
  return send("/transport/v1/runs/" + id + "/rework-sessions", "POST", { client_request_id: clientRequestId, skill_release_id: skillReleaseId }, key);
}
async function businessTransport(path2, method = "GET", body, key) {
  return send("/transport/v1" + path2, method, body, key);
}
async function queryRecords(runId, body) {
  await authenticate();
  if (!UUID3.test(runId)) throw fault("INVALID_RESULT_SCOPE", "\u8BF7\u9009\u62E9\u6709\u6548\u7684\u7ED3\u679C\u3002");
  return raw("/transport/v1/runs/" + runId + "/records/query", "POST", body);
}
function deletionReference() {
  const value = scope ? getStored("p07-deletion-" + scope) : null;
  return (value == null ? void 0 : value.owner_id) === state.accountId && UUID3.test(value.id) ? value.id : null;
}
function rememberDeletion(job) {
  if (scope && UUID3.test(job == null ? void 0 : job.deletion_request_id)) store("p07-deletion-" + scope, { owner_id: state.accountId, id: job.deletion_request_id });
}
function clearDraft(preserveReferences = false) {
  resetMemory();
  if (!preserveReferences) remember();
}
function pendingRecovery() {
  var _a3;
  return (_a3 = journal == null ? void 0 : journal.current()) != null ? _a3 : null;
}
function recoveryView() {
  var _a3;
  let entry;
  try {
    entry = pendingRecovery();
  } catch (e) {
    return { status: "LOCAL_INVALID", title: "\u539F\u8BF7\u6C42\u51ED\u636E\u4E0D\u53EF\u8BFB\u53D6", message: "\u672C\u673A\u51ED\u636E\u5F02\u5E38\uFF0C\u5DF2\u505C\u6B62\u65B0\u63D0\u4EA4\u3002\u8BF7\u5728\u539F\u8D26\u53F7\u6838\u5BF9\u4EFB\u52A1\u4E0E\u8BA2\u5355\u6216\u8054\u7CFB\u552E\u540E\uFF0C\u4E0D\u8981\u6E05\u9664\u51ED\u636E\u540E\u91CD\u4ED8\u3002", keySuffix: "\u4E0D\u53EF\u6838\u5BF9", canCancel: false, canAcknowledge: false };
  }
  if (!entry) return null;
  const messages = { UNKNOWN: "\u4E0A\u6B21\u63D0\u4EA4\u672A\u6536\u5230\u53EF\u9760\u7ED3\u679C\u3002\u5148\u67E5\u8BE2\u539F\u52A8\u4F5C\uFF0C\u4E0D\u8981\u91CD\u590D\u63D0\u4EA4\u3002", COMMITTED: "\u539F\u52A8\u4F5C\u5DF2\u63D0\u4EA4\u3002\u8BF7\u8BFB\u53D6\u5F53\u524D\u4EFB\u52A1\u6216\u8BA2\u5355\uFF1B\u4E0D\u4F1A\u91CD\u53D1\u539F\u8BF7\u6C42\u3002", RETIRED: "\u539F\u52A8\u4F5C\u66FE\u63D0\u4EA4\uFF0C\u6B63\u6587\u56DE\u6267\u5DF2\u6E05\u7406\u3002\u53EA\u80FD\u8BFB\u53D6\u5F53\u524D\u8D44\u6E90\uFF0C\u4E0D\u4F1A\u91CD\u653E\u3002", CANCELED: "\u539F\u8BF7\u6C42\u5DF2\u505C\u6B62\uFF0C\u8FDF\u5230\u8BF7\u6C42\u4E0D\u80FD\u518D\u6267\u884C\u3002\u6B63\u6587\u6CA1\u6709\u4FDD\u5B58\u5728\u672C\u673A\uFF0C\u9700\u8981\u65F6\u7531\u4F60\u91CD\u65B0\u586B\u5199\u3002", NOT_OBSERVED: "\u6682\u672A\u67E5\u5230\u63D0\u4EA4\u51ED\u636E\uFF0C\u4E0D\u8868\u793A\u539F\u8BF7\u6C42\u4E00\u5B9A\u672A\u6267\u884C\u3002\u53EF\u7A0D\u540E\u518D\u67E5\uFF0C\u6216\u660E\u786E\u505C\u6B62\u5C1A\u672A\u63D0\u4EA4\u7684\u539F\u8BF7\u6C42\u3002", BUSY: "\u539F\u8BF7\u6C42\u4ECD\u5728\u6838\u5BF9\u6216\u63D0\u4EA4\u4E2D\uFF0C\u8BF7\u7A0D\u540E\u67E5\u8BE2\uFF0C\u4E0D\u8981\u91CD\u53D1\u3002", LEGACY_UNAVAILABLE: "\u5386\u53F2\u52A8\u4F5C\u7F3A\u5C11\u5B89\u5168\u6062\u590D\u51ED\u636E\u3002\u8BF7\u6838\u5BF9\u4EFB\u52A1\u4E0E\u539F\u8BA2\u5355\u6216\u8054\u7CFB\u552E\u540E\uFF0C\u4E0D\u81EA\u52A8\u91CD\u53D1\u3002", ORDER_REFERENCE: "\u5DF2\u627E\u56DE\u539F\u8BA2\u5355\u5F15\u7528\uFF1B\u8FD9\u4E0D\u8BC1\u660E\u4ED8\u6B3E\u6210\u529F\u3002\u8BF7\u8BFB\u53D6\u539F\u8BA2\u5355\u5B9E\u9645\u72B6\u6001\uFF0C\u4E0D\u4F1A\u81EA\u52A8\u6253\u5F00\u6536\u94F6\u3002" };
  const observed = ((_a3 = state.recoveryResult) == null ? void 0 : _a3.key) === entry.key ? state.recoveryResult : null;
  return {
    status: entry.status,
    title: "\u4E0A\u6B21\u63D0\u4EA4\u5F85\u6838\u5BF9",
    message: messages[entry.status],
    keySuffix: entry.key.slice(-8),
    canCancel: entry.status === "NOT_OBSERVED" && (observed == null ? void 0 : observed.cancel_supported) === true,
    canAcknowledge: !!observed && ["COMMITTED", "RETIRED", "CANCELED", "ORDER_REFERENCE"].includes(entry.status)
  };
}
function validateObservation(data) {
  if ((data == null ? void 0 : data.protocol) !== "P07-REQUEST-RECOVERY-1" || data.replay_allowed !== false || !["COMMITTED", "RETIRED", "CANCELED", "NOT_OBSERVED", "BUSY", "LEGACY_UNAVAILABLE", "ORDER_REFERENCE"].includes(data.status) || !data.references || typeof data.references !== "object") throw fault("RECOVERY_RESPONSE_INVALID", "\u539F\u52A8\u4F5C\u6838\u5BF9\u54CD\u5E94\u4E0D\u53EF\u7528\uFF0C\u672A\u89E3\u9664\u63D0\u4EA4\u4FDD\u62A4\u3002");
  const refs = {}, allowed = ["session_id", "task_id", "run_id", "order_id", "operation_id", "template_id", "deletion_request_id", "upload_id", "source_id", "contract_id", "binding_id", "quote_id", "ticket_id", "consent_id", "authorization_id", "preview_id", "revision_intent_id"];
  for (const [key, value] of Object.entries(data.references)) {
    if (!allowed.includes(key) || !UUID3.test(value)) throw fault("RECOVERY_RESPONSE_INVALID", "\u539F\u52A8\u4F5C\u5F15\u7528\u4E0D\u53EF\u6838\u5BF9\u3002");
    refs[key] = value;
  }
  return __spreadProps(__spreadValues({}, data), { references: refs });
}
async function recoverOriginal(cancel = false) {
  await authenticate();
  const entry = journal.current();
  if (!entry) return null;
  const identity = { method: entry.method, path: entry.path, intent_sha256: entry.intent_sha256 };
  const url = "/transport/v1/request-recovery/" + entry.key;
  const data = validateObservation(cancel ? await raw(url + "/cancel", "POST", __spreadProps(__spreadValues({}, identity), { confirm: true })) : await raw(url + "?" + Object.entries(identity).map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&")));
  state.recoveryResult = __spreadProps(__spreadValues({}, data), { key: entry.key });
  journal.mark(data.status);
  return recoveryView();
}
async function acknowledgeRecovery() {
  await authenticate();
  const entry = journal.current(), result = state.recoveryResult;
  if (!entry || (result == null ? void 0 : result.key) !== entry.key || !["COMMITTED", "RETIRED", "CANCELED", "ORDER_REFERENCE"].includes(result.status)) throw fault("RECOVERY_REQUIRED", "\u8BF7\u5148\u6838\u5BF9\u539F\u52A8\u4F5C\u7ED3\u679C\u3002");
  const refs = result.references, workflow = /\/(agent-sessions|correction-sessions|bulk-decisions|issue-reviews|decisions)$/.test(entry.path);
  const ids = {};
  for (const [key, name] of [["session_id", "session"], ["task_id", "task"], ["run_id", "run"], ["order_id", "order"]]) if (refs[key]) ids[name] = refs[key];
  if (workflow) {
    delete ids.task;
    delete ids.run;
    delete ids.order;
    if (entry.path.endsWith("/correction-sessions")) ids.purpose = "PLATFORM_CORRECTION";
  }
  if (result.status !== "CANCELED") {
    const previous = safeIds(getStored(currentKey()));
    if (entry.path.endsWith("/rework-sessions") || entry.path.endsWith("/bulk-decision-previews") || entry.path.endsWith("/issue-review-previews")) {
      delete ids.session;
      ids.reworkSession = refs.session_id;
      ids.reworkForRun = refs.run_id;
    }
    saveIds(workflow ? ids : __spreadValues(__spreadValues({}, previous), ids));
    if (refs.deletion_request_id) {
      rememberDeletion(refs);
      resetMemory();
      saveIds({});
    }
  }
  if (refs.upload_id) {
    const receipt = validateReceipt(await raw("/transport/v1/uploads/" + refs.upload_id + "/receipt"), uploadQueue.get(refs.upload_id));
    uploadQueue.observe(receipt);
    if (entry.path.endsWith("/resume")) uploadQueue.rotate(refs.upload_id, "resume");
  }
  if (result.status === "CANCELED") {
    for (const item of uploadQueue.list()) for (const action of ["resume", "abandon", "complete", "link"]) if (item[action + "_key"] === entry.key) uploadQueue.rotate(item.upload_id, action);
  }
  journal.clear();
  state.recoveryResult = null;
  resetMemory();
  await restore();
  if (refs.order_id) {
    state.order = await api("/orders/" + refs.order_id);
    const ctx = await orderContext(refs.order_id);
    state.task = await api("/tasks/" + ctx.task_id);
    state.session = await api("/agent-sessions/" + ctx.session_id);
    state.run = ctx.run_id ? await api("/runs/" + ctx.run_id) : null;
    remember();
  }
  return { status: result.status };
}
function uploadQueueView(taskId = ((_a3) => (_a3 = state.task) == null ? void 0 : _a3.task_id)()) {
  if (!uploadQueue || !taskId) return [];
  return uploadRows(uploadQueue.list().filter((i) => i.task_id === taskId), state.uploadReceipts);
}
async function refreshUploads(taskId = ((_a3) => (_a3 = state.task) == null ? void 0 : _a3.task_id)()) {
  await authenticate();
  if (!taskId) return [];
  const result = await raw("/transport/v1/tasks/" + taskId + "/uploads");
  if ((result == null ? void 0 : result.protocol) !== "P07-UPLOAD-LIST-1" || result.task_id !== taskId || result.complete !== true || !Array.isArray(result.items) || result.items.length > 11) throw fault("UPLOAD_RECOVERY_INVALID", "\u539F\u4EFB\u52A1\u4E0A\u4F20\u6E05\u5355\u4E0D\u5B8C\u6574\uFF0C\u672A\u81EA\u52A8\u6062\u590D\u3002");
  const receipts = result.items.map((r) => validateReceipt(r, uploadQueue.get(r.upload_id)));
  if (new Set(receipts.map((r) => r.upload_id)).size !== receipts.length || receipts.some((r) => r.task_id !== taskId || state.session && r.session_id !== state.session.session_id)) throw fault("UPLOAD_RECOVERY_INVALID", "\u4E0A\u4F20\u6E05\u5355\u4E0D\u5C5E\u4E8E\u5F53\u524D\u4EFB\u52A1\u3002");
  const present = new Set(receipts.map((r) => r.upload_id));
  for (const known of uploadQueue.list().filter((i) => i.task_id === taskId && !present.has(i.upload_id) && !["ABANDONED", "CLOSED"].includes(i.phase))) {
    const receipt = validateReceipt(await raw("/transport/v1/uploads/" + known.upload_id + "/receipt"), known);
    receipts.push(receipt);
  }
  for (const receipt of receipts) uploadQueue.observe(receipt);
  state.uploadReceipts = receipts;
  return uploadQueueView(taskId);
}
async function readUploadReceipt(id) {
  var _a3, _b2;
  await authenticate();
  const known = uploadQueue.get(id);
  if (!known || known.task_id !== ((_a3 = state.task) == null ? void 0 : _a3.task_id) || known.session_id !== ((_b2 = state.session) == null ? void 0 : _b2.session_id)) throw fault("UPLOAD_SCOPE_MISMATCH", "\u8BF7\u9009\u62E9\u5F53\u524D\u4EFB\u52A1\u7684\u539F\u4E0A\u4F20\u3002");
  const receipt = validateReceipt(await raw("/transport/v1/uploads/" + id + "/receipt"), known);
  uploadQueue.observe(receipt);
  state.uploadReceipts = [...state.uploadReceipts.filter((r) => r.upload_id !== id), receipt];
  return receipt;
}
function matchingUpload(role, bytes, digest) {
  var _a3;
  return (_a3 = uploadQueue == null ? void 0 : uploadQueue.list().find((i) => {
    var _a4;
    return i.task_id === ((_a4 = state.task) == null ? void 0 : _a4.task_id) && i.role === role && i.expected_bytes === bytes && i.expected_sha256 === digest && !["REMOVED", "ABANDONED", "CLOSED"].includes(i.phase);
  })) != null ? _a3 : null;
}
async function transferOriginalUpload(path2, grant) {
  var _a3, _b2, _c, _d, _e;
  await authenticate();
  if (journal.current()) throw fault("RECOVERY_REQUIRED", "\u8BF7\u5148\u6838\u5BF9\u4E0A\u6B21JSON\u63D0\u4EA4\uFF0C\u5F53\u524D\u4E0D\u4F1A\u4F20\u8F93\u6587\u4EF6\u3002");
  const originalQueue = uploadQueue, known = originalQueue.get(grant == null ? void 0 : grant.upload_id), epoch = identityEpoch;
  if (!known || known.task_id !== ((_a3 = state.task) == null ? void 0 : _a3.task_id) || known.session_id !== ((_b2 = state.session) == null ? void 0 : _b2.session_id) || grant.limited_upload_target !== apiBase + "/transport/v1/uploads/" + known.upload_id || ((_c = grant.limits) == null ? void 0 : _c.bytes) !== known.expected_bytes || ((_d = grant.limits) == null ? void 0 : _d.sha256) !== known.expected_sha256 || ((_e = grant.limits) == null ? void 0 : _e.mime) !== known.mime || typeof grant.upload_token !== "string") throw fault("UPLOAD_RECOVERY_INVALID", "\u4E0A\u4F20\u8BB8\u53EF\u4E0E\u539F\u4EFB\u52A1\u8BA1\u91CF\u4E0D\u7B26\uFF0C\u672A\u53D1\u9001\u6587\u4EF6\u3002");
  originalQueue.markUnknown(known.upload_id);
  try {
    const observed = await upload(path2, grant);
    if (epoch !== identityEpoch) throw fault("AUTH_CONTEXT_CHANGED", "\u8D26\u53F7\u5DF2\u53D8\u5316\uFF0C\u65E7\u4E0A\u4F20\u56DE\u6267\u4E0D\u4F1A\u7528\u4E8E\u65B0\u8D26\u53F7\u3002");
    if ((observed == null ? void 0 : observed.upload_id) !== known.upload_id || observed.observed_bytes !== known.expected_bytes || observed.observed_sha256 !== known.expected_sha256) throw fault("UPLOAD_RECEIPT_MISMATCH", "\u4E0A\u4F20\u54CD\u5E94\u4E0E\u539F\u8BB8\u53EF\u4E0D\u7B26\uFF0C\u8BF7\u67E5\u8BE2\u539F\u56DE\u6267\u3002");
    return readUploadReceipt(known.upload_id);
  } catch (e) {
    if (epoch === identityEpoch) state.uploadReceipts = state.uploadReceipts.filter((r) => r.upload_id !== known.upload_id);
    throw e;
  }
}
async function resumeOriginalUpload(id, path2, bytes, digest) {
  const receipt = await readUploadReceipt(id);
  if (!receipt.can_resume) throw fault("UPLOAD_RESUME_UNAVAILABLE", "\u539F\u4E0A\u4F20\u4E0D\u662F\u5F85\u7EED\u4F20\u72B6\u6001\uFF0C\u8BF7\u5148\u6838\u5BF9\u56DE\u6267\u3002");
  const item = uploadQueue.get(id);
  if (bytes !== item.expected_bytes || digest !== item.expected_sha256) throw fault("UPLOAD_IDENTITY_MISMATCH", "\u8BF7\u91CD\u65B0\u9009\u62E9\u4E0E\u539Fupload\u5927\u5C0F\u3001\u6458\u8981\u5B8C\u5168\u4E00\u81F4\u7684\u6587\u4EF6\u3002\u4E0D\u4F1A\u521B\u5EFA\u65B0\u4E0A\u4F20\u3002");
  const grant = await businessTransport("/uploads/" + id + "/resume", "POST", { expected_bytes: bytes, expected_sha256: digest }, item.resume_key);
  uploadQueue.rotate(id, "resume");
  return transferOriginalUpload(path2, grant);
}
async function finishOriginalUpload(id) {
  var _a3;
  let receipt = await readUploadReceipt(id);
  if (!receipt.editable) throw fault("UPLOAD_RESUME_UNAVAILABLE", "\u5F53\u524D\u4EFB\u52A1\u4E0D\u53EF\u7EE7\u7EED\u6587\u4EF6\u63A5\u6536\u6216\u8D44\u6599\u5173\u8054\u3002");
  const item = uploadQueue.get(id);
  if (receipt.status === "RECEIVED") {
    await api("/uploads/" + id + "/complete", "POST", { observed_hash: item.expected_sha256 }, item.complete_key);
    receipt = await readUploadReceipt(id);
  }
  if (receipt.status !== "COMPLETED") throw fault("UPLOAD_NOT_RECEIVED", "\u539F\u6587\u4EF6\u5C1A\u672A\u5B8C\u6574\u63A5\u6536\uFF0C\u8BF7\u5148\u67E5\u8BE2\u56DE\u6267\u3002");
  if (receipt.removed) throw fault("UPLOAD_SCOPE_REMOVED", "\u6B64\u539F\u4EF6\u5DF2\u7531\u7528\u6237\u660E\u786E\u79FB\u9664\uFF0C\u4E0D\u4F1A\u6062\u590D\u539F\u8303\u56F4\u3002");
  if (receipt.linked) return receipt;
  const task = await refreshTask();
  if (task.task_id !== receipt.task_id || ((_a3 = state.session) == null ? void 0 : _a3.session_id) !== receipt.session_id) throw fault("UPLOAD_SCOPE_MISMATCH", "\u9875\u9762\u4EFB\u52A1\u5DF2\u5207\u6362\uFF0C\u65E7\u6587\u4EF6\u4E0D\u4F1A\u52A0\u5165\u5F53\u524D\u8303\u56F4\u3002");
  if (receipt.role === "TEMPLATE") await api("/tasks/" + task.task_id + "/standard", "POST", { expected_task_version: task.version, template_source_id: receipt.source_id }, item.link_key);
  else await api("/tasks/" + task.task_id + "/sources", "POST", { role: "SOURCE", source_id: receipt.source_id, expected_task_version: task.version }, item.link_key);
  return readUploadReceipt(id);
}
async function abandonOriginalUpload(id) {
  const receipt = await readUploadReceipt(id);
  if (!receipt.editable || receipt.source_id !== null || ["COMPLETED", "BUSY", "CLOSED", "ABANDONED"].includes(receipt.status)) throw fault("UPLOAD_RESUME_UNAVAILABLE", "\u6B64\u539F\u4E0A\u4F20\u4E0D\u80FD\u76F4\u63A5\u653E\u5F03\uFF0C\u8BF7\u5148\u6838\u5BF9\u56DE\u6267\u3002");
  const item = uploadQueue.get(id);
  await businessTransport("/uploads/" + id + "/abandon", "POST", { expected_bytes: item.expected_bytes, expected_sha256: item.expected_sha256 }, item.abandon_key);
  return readUploadReceipt(id);
}

// miniapp/src/source-events.js
var protocol = "P07-SOURCE-EVENT-1";
var kind = "INDEPENDENT_EVENT";
var uuid2 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var active = (source) => source.role === "SOURCE" && source.status === "RECEIVED" && uuid2.test(source.source_id) && /^[0-9a-f]{64}$/.test(source.sha256);
function eventRows(sources, correction) {
  const number2 = new Map(sources.filter((s) => s.role === "SOURCE").map((s, i) => [s.source_id, i + 1]));
  return sources.map((s) => {
    var _a3;
    const parent = (_a3 = s.duplicate_relation) == null ? void 0 : _a3.original_source_id;
    const role = s.role === "TEMPLATE" ? "\u89C4\u8303\u6587\u4EF6" : "\u8D44\u6599 " + number2.get(s.source_id);
    return __spreadProps(__spreadValues({}, s), {
      sourceLabel: role + " \xB7 " + (s.status === "RECEIVED" ? "\u5DF2\u63A5\u6536" : "\u539F\u4EF6\u5DF2\u6E05\u7406") + " \xB7 " + s.bytes + " \u5B57\u8282",
      eventLabel: parent ? number2.has(parent) ? "\u4E0E\u8D44\u6599 " + number2.get(parent) + " \u5185\u5BB9\u76F8\u540C\uFF0C\u6309\u53E6\u4E00\u6B21\u4E1A\u52A1\u5904\u7406" : "\u539F\u9879\u5DF2\u79FB\u9664\uFF0C\u672C\u6B21\u4E1A\u52A1\u4ECD\u4FDD\u7559" : "",
      canRepeat: !correction && active(s) && number2.size < 10
    });
  });
}
function eventReview(state2, displayed, id) {
  var _a3, _b2;
  const task = state2.task, session = state2.session, original = (_a3 = task == null ? void 0 : task.sources) == null ? void 0 : _a3.find((s) => s.source_id === id);
  if (!original || !active(original) || state2.correction || !["INPUT_RECEIVED", "WAITING_CONFIRMATION", "QUOTABLE"].includes(session == null ? void 0 : session.status) || task.agent_session_id !== session.session_id || (displayed == null ? void 0 : displayed.task_id) !== task.task_id || displayed.version !== task.version || !((_b2 = displayed.sources) == null ? void 0 : _b2.some((s) => s.source_id === id && s.sha256 === original.sha256 && active(s)))) throw new Error("\u8D44\u6599\u6216\u4F1A\u8BDD\u5DF2\u53D8\u5316\uFF0C\u8BF7\u5237\u65B0\u6E05\u5355\u540E\u518D\u9009\u62E9\u3002");
  const count = task.sources.filter((s) => s.role === "SOURCE").length;
  if (count >= 10) throw new Error("\u8D44\u6599\u5DF2\u8FBE\u5230 10 \u4EFD\u4E0A\u9650\u3002");
  return {
    owner: state2.accountId,
    sessionId: session.session_id,
    taskId: task.task_id,
    version: task.version,
    setVersion: task.source_set_version,
    sourceId: id,
    sha256: original.sha256,
    count,
    next: count + 1
  };
}
function eventBody(review, current) {
  if (!review || !current || Object.keys(current).some((k) => review[k] !== current[k])) throw new Error("\u539F\u786E\u8BA4\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u8D44\u6599\u3002");
  return {
    role: "SOURCE",
    source_id: review.sourceId,
    expected_task_version: review.version,
    duplicate_relation: { protocol, kind, original_source_id: review.sourceId, expected_sha256: review.sha256, confirm: true }
  };
}
function checkEventReceipt(review, response) {
  const source = response == null ? void 0 : response.received_source, relation = source == null ? void 0 : source.duplicate_relation;
  if (!source || !active(source) || source.source_id === review.sourceId || source.sha256 !== review.sha256 || response.reused_existing === true || (relation == null ? void 0 : relation.protocol) !== protocol || relation.kind !== kind || relation.original_source_id !== review.sourceId || response.task_version !== review.version + 1 || response.source_set_version !== review.setVersion + 1)
    throw new Error("\u672A\u6838\u5B9E\u53E6\u8BA1\u7ED3\u679C\uFF0C\u8BF7\u5237\u65B0\u6E05\u5355\uFF0C\u4E0D\u8981\u91CD\u590D\u63D0\u4EA4\u3002");
}

// miniapp/src/pages.generated.js
var titles = { "MP01": "\u6574\u7406\u9996\u9875", "MP02": "\u8D44\u6599\u6E05\u5355", "MP03": "\u89C4\u8303\u8F93\u5165", "MP04": "\u9884\u68C0\u4E0E\u62A5\u4EF7", "MP05": "\u5904\u7406\u8FDB\u5EA6", "MP06": "\u63A8\u8350\u89C4\u8303", "MP07": "\u5B57\u6BB5\u7F16\u8F91", "MP08": "\u7ED3\u679C\u6982\u89C8", "MP09": "\u95EE\u9898\u5217\u8868", "MP10": "\u8BB0\u5F55\u95EE\u9898\u8BE6\u60C5", "MP11": "\u6765\u6E90\u4F9D\u636E", "MP12": "\u7ED3\u679C\u9886\u53D6", "MP13": "\u4EFB\u52A1\u5217\u8868", "MP14": "\u6211\u7684\u89C4\u8303", "MP15": "\u6211\u7684", "MP16": "\u8BA2\u5355\u8BE6\u60C5", "MP17": "\u9690\u79C1\u4E0E\u6570\u636E\u7BA1\u7406", "MP18": "\u5E2E\u52A9\u4E0E\u552E\u540E" };

// miniapp/src/value-rule-editor.js
var calculationModes = [{ value: "DERIVE", label: "\u4ECE\u53EF\u9760\u5B57\u6BB5\u6D3E\u751F" }, { value: "DEFAULT", label: "\u660E\u786E\u7F3A\u5931\u65F6\u6761\u4EF6\u9ED8\u8BA4" }];
var calculationOps = [{ value: "FIELD", label: "\u590D\u5236\u539F\u5B57\u6BB5" }, { value: "DECIMAL_ADD", label: "\u52A0" }, { value: "DECIMAL_SUBTRACT", label: "\u51CF" }, { value: "DECIMAL_MULTIPLY", label: "\u4E58" }, { value: "DECIMAL_DIVIDE", label: "\u9664" }];
function valueDependencies(rule) {
  var _a3;
  const ids = /* @__PURE__ */ new Set();
  if (!rule) return [];
  const pending = [{ node: rule.expression, depth: 0 }];
  let count = 0;
  while (pending.length) {
    const { node, depth } = pending.pop();
    if (!node || depth > 8 || ++count > 64) throw new Error("\u8BA1\u7B97\u89C4\u5219\u8FC7\u4E8E\u590D\u6742\uFF0C\u8BF7\u5148\u7531\u670D\u52A1\u7AEF\u6838\u9A8C\u3002");
    if (node.op === "FIELD") ids.add(node.field_id);
    for (const n of (_a3 = node.args) != null ? _a3 : []) pending.push({ node: n, depth: depth + 1 });
  }
  if (rule.mode === "DEFAULT") {
    ids.add(rule.source_field_id);
    ids.add(rule.when.field_id);
  }
  return [...ids];
}
function expressionText(node, label) {
  var _a3;
  if (node.op === "FIELD") return label(node.field_id);
  if (node.op === "CONST") return String(node.value) + (node.unit ? " " + node.unit : "");
  const symbols = { DECIMAL_ADD: " + ", DECIMAL_SUBTRACT: " \u2212 ", DECIMAL_MULTIPLY: " \xD7 ", DECIMAL_DIVIDE: " \xF7 " };
  return "(" + node.args.map((n) => expressionText(n, label)).join((_a3 = symbols[node.op]) != null ? _a3 : " ? ") + ")";
}
function describeCalculation(rule, fields) {
  if (!rule) return "\u672A\u8BBE\u7F6E\u6D3E\u751F\u6216\u9ED8\u8BA4\u89C4\u5219";
  try {
    valueDependencies(rule);
  } catch (e) {
    return "\u590D\u6742\u8BA1\u7B97\uFF1A\u8BF7\u5148\u7531\u670D\u52A1\u7AEF\u6838\u9A8C";
  }
  const label = (id) => {
    var _a3, _b2;
    return (_b2 = (_a3 = fields.find((f) => f.field_id === id)) == null ? void 0 : _a3.label) != null ? _b2 : id;
  };
  return rule.mode === "DEFAULT" ? label(rule.source_field_id) + " \u6709\u503C\u5219\u590D\u5236\uFF1B\u4EC5\u5728\u660E\u786E\u7F3A\u5931\u4E14 " + label(rule.when.field_id) + " = " + String(rule.when.equals) + " \u4E14\u7F3A\u5931\u6458\u5F55\u4E3A\u300C" + rule.missing_text + "\u300D\u65F6\u9ED8\u8BA4 " + expressionText(rule.expression, label) : expressionText(rule.expression, label);
}
function constantFor(field, text) {
  if (typeof text !== "string" || text === "" || text.length > 1e3) throw new Error("\u8BF7\u586B\u5199\u660E\u786E\u5E38\u91CF\uFF1B\u7A7A\u8F93\u5165\u4E0D\u662F\u6279\u51C6\u503C\u3002");
  let value = text;
  if (field.type === "INTEGER") {
    if (!/^-?(0|[1-9][0-9]*)$/.test(text) || !Number.isSafeInteger(Number(text))) throw new Error("\u6574\u6570\u5E38\u91CF\u8D85\u51FA\u7CBE\u5EA6\u3002");
    value = Number(text);
  }
  if (field.type === "DECIMAL" && !/^-?(0|[1-9][0-9]{0,29})(\.[0-9]{1,18})?$/.test(text)) throw new Error("\u5C0F\u6570\u5E38\u91CF\u5FC5\u987B\u4E3A\u7CBE\u786E\u5341\u8FDB\u5236\u6587\u672C\u3002");
  if (field.type === "BOOLEAN") {
    if (!["true", "false"].includes(text)) throw new Error("\u5E03\u5C14\u5E38\u91CF\u4EC5\u53EF\u586B\u5199 true \u6216 false\u3002");
    value = text === "true";
  }
  if (!["TEXT", "ENUM", "INTEGER", "DECIMAL", "BOOLEAN"].includes(field.type)) throw new Error("\u5F53\u524D\u4E0D\u652F\u6301\u6B64\u5E38\u91CF\u7C7B\u578B\u3002");
  return { op: "CONST", value, value_type: field.type, unit: ["INTEGER", "DECIMAL"].includes(field.type) ? field.unit : null };
}
function valueRuleFromForm(schema, form, ruleId) {
  const target = schema.fields.find((f) => f.field_id === form.calcTarget), left = schema.fields.find((f) => f.field_id === form.calcLeft), right = schema.fields.find((f) => f.field_id === form.calcRight);
  if (!target || !left || target.field_id === left.field_id) throw new Error("\u8BF7\u9009\u62E9\u4E0D\u540C\u7684\u76EE\u6807\u5B57\u6BB5\u548C\u539F\u5B57\u6BB5\u3002");
  if (typeof form.calcReason !== "string" || !form.calcReason.trim() || form.calcReason.length > 500) throw new Error("\u8BF7\u5199\u660E\u6279\u51C6\u8BA1\u7B97\u6216\u9ED8\u8BA4\u7684\u8BF4\u660E\u3002");
  if (!["TEXT", "ENUM", "BOOLEAN", "INTEGER", "DECIMAL"].includes(target.type)) throw new Error("\u5F53\u524D\u8BA1\u7B97\u4E0D\u5904\u7406\u65E5\u671F\u3001\u65F6\u95F4\u6216\u590D\u6742\u7C7B\u578B\u3002");
  if (target.type === "DECIMAL" && (!Number.isInteger(target.scale) || target.scale < 0 || target.scale > 18)) throw new Error("\u8BA1\u7B97\u5C0F\u6570\u5B57\u6BB5\u987B\u5148\u660E\u786E0\u81F318\u4F4D\u7CBE\u5EA6\u3002");
  const rule = { version: "P07-VALUE-RULE-1", rule_id: ruleId, mode: form.calcMode, reason: form.calcReason.trim(), expression: { op: "FIELD", field_id: left.field_id } };
  if (form.calcMode === "DEFAULT") {
    const guard = schema.fields.find((f) => f.field_id === form.calcGuard);
    if (!guard || guard.field_id === target.field_id || guard.field_id === left.field_id || left.value_rule) throw new Error("\u9ED8\u8BA4\u987B\u9009\u62E9\u4E0D\u540C\u7684\u539F\u5B57\u6BB5\u4E0E\u6761\u4EF6\u5B57\u6BB5\uFF1B\u539F\u5B57\u6BB5\u4E0D\u80FD\u5DF2\u6709\u8BA1\u7B97\u89C4\u5219\u3002");
    if (typeof form.calcMissingText !== "string" || !form.calcMissingText.trim() || form.calcMissingText.length > 1e3) throw new Error("\u8BF7\u586B\u5199\u5DF2\u6279\u51C6\u7684\u539F\u5B57\u6BB5\u7F3A\u5931\u5B8C\u6574\u6458\u5F55\uFF0C\u4E0D\u80FD\u7528\u65E0\u5173\u8BC1\u636E\u89E6\u53D1\u9ED8\u8BA4\u3002");
    rule.source_field_id = left.field_id;
    rule.missing_text = form.calcMissingText;
    rule.when = { field_id: guard.field_id, equals: constantFor(guard, form.calcGuardValue).value };
    rule.expression = constantFor(target, form.calcConstant);
  } else if (form.calcMode === "DERIVE") {
    if (form.calcOp !== "FIELD") {
      if (!right || right.field_id === target.field_id || !calculationOps.some((x) => x.value === form.calcOp)) throw new Error("\u8BF7\u9009\u62E9\u7B2C\u4E8C\u4E2A\u4F9D\u8D56\u5B57\u6BB5\u548C\u5DF2\u652F\u6301\u8FD0\u7B97\u3002");
      rule.expression = { op: form.calcOp, args: [{ op: "FIELD", field_id: left.field_id }, { op: "FIELD", field_id: right.field_id }] };
    }
  } else throw new Error("\u8BF7\u9009\u62E9\u660E\u786E\u7684\u8BA1\u7B97\u65B9\u5F0F\u3002");
  return rule;
}

// miniapp/src/schema-editor.js
var fieldTypes = [
  { value: "TEXT", label: "\u6587\u672C" },
  { value: "DECIMAL", label: "\u7CBE\u786E\u5C0F\u6570" },
  { value: "INTEGER", label: "\u6574\u6570" },
  { value: "BOOLEAN", label: "\u662F\u6216\u5426" },
  { value: "DATE", label: "\u65E5\u671F" },
  { value: "DATETIME", label: "\u542B\u65F6\u533A\u65F6\u95F4" },
  { value: "ENUM", label: "\u679A\u4E3E\u9009\u9879" }
];
var comparators = [
  { value: "EQ", label: "\u7B49\u4E8E" },
  { value: "NE", label: "\u4E0D\u7B49\u4E8E" },
  { value: "GT", label: "\u5927\u4E8E" },
  { value: "GE", label: "\u5927\u4E8E\u7B49\u4E8E" },
  { value: "LT", label: "\u5C0F\u4E8E" },
  { value: "LE", label: "\u5C0F\u4E8E\u7B49\u4E8E" }
];
var clone = (value) => JSON.parse(JSON.stringify(value));
function describeRule(rule, fields) {
  var _a3, _b2, _c, _d, _e;
  const label = (id) => {
    var _a4, _b3;
    return (_b3 = (_a4 = fields.find((f) => f.field_id === id)) == null ? void 0 : _a4.label) != null ? _b3 : id;
  };
  if (rule.op === "FIELD") return label(rule.field_id);
  if (rule.op === "CONST") return String(rule.value);
  if (rule.op === "COMPARE") return ((_a3 = rule.args) != null ? _a3 : []).map((x) => describeRule(x, fields)).join(" " + ((_c = (_b2 = comparators.find((c) => c.value === rule.comparator)) == null ? void 0 : _b2.label) != null ? _c : "\u6BD4\u8F83") + " ");
  if (rule.op === "REQUIRED_IF") return "\u5F53 " + describeRule(rule.args[0], fields) + " \u65F6\uFF0C" + label(rule.field_id) + " \u5FC5\u586B";
  const names = { AND: " \u5E76\u4E14 ", OR: " \u6216\u8005 ", DECIMAL_ADD: " + ", DECIMAL_SUBTRACT: " \u2212 ", DECIMAL_MULTIPLY: " \xD7 ", DECIMAL_DIVIDE: " \xF7 " };
  return "(" + ((_d = rule.args) != null ? _d : []).map((x) => describeRule(x, fields)).join((_e = names[rule.op]) != null ? _e : "\u3001") + ")";
}
function editorView(schema) {
  return { draft: schema, fields: schema.fields.map((f) => {
    var _a3, _b2, _c, _d, _e, _f;
    return __spreadProps(__spreadValues({}, f), {
      typeLabel: (_a3 = fieldTypes.find((t) => t.value === f.type)) == null ? void 0 : _a3.label,
      calculationSummary: describeCalculation(f.value_rule, schema.fields),
      hasValueRule: !!f.value_rule,
      formatPattern: (_c = (_b2 = f.text_format) == null ? void 0 : _b2.pattern) != null ? _c : "",
      formatLimit: (_e = (_d = f.text_format) == null ? void 0 : _d.max_codepoints) != null ? _e : 64,
      formatSummary: f.text_format ? "\u6574\u503C\u683C\u5F0F " + f.text_format.pattern + " \xB7 \u6700\u591A " + f.text_format.max_codepoints + " \u5B57\u7B26" : "\u672A\u8BBE\u7F6E\u683C\u5F0F\u7EA6\u675F",
      enumText: ((_f = f.enum_values) != null ? _f : []).join("\n")
    });
  }), ruleViews: schema.rules.map((r, index) => ({ index, label: describeRule(r, schema.fields) })) };
}
function schemaPatch(original, draft) {
  const patches = [];
  for (const field of original.fields) if (!draft.fields.some((f) => f.field_id === field.field_id)) patches.push({ op: "REMOVE_FIELD", field_id: field.field_id });
  for (const field of draft.fields) {
    const old = original.fields.find((f) => f.field_id === field.field_id);
    if (!old) patches.push({ op: "ADD_FIELD", field });
    else if (JSON.stringify(old) !== JSON.stringify(field)) patches.push({ op: "UPDATE_FIELD", field_id: field.field_id, field });
  }
  for (const [property, op] of [["purpose", "SET_PURPOSE"], ["identity_keys", "SET_IDENTITY_KEYS"], ["locale", "SET_LOCALE"], ["timezone", "SET_TIMEZONE"], ["export_policy", "SET_EXPORT_POLICY"]]) if (JSON.stringify(original[property]) !== JSON.stringify(draft[property])) patches.push({ op, [property]: clone(draft[property]) });
  if (original.row_kind !== draft.row_kind) patches.push({ op: "SET_ROW_KIND", row_kind: draft.row_kind });
  if (original.rounding !== draft.rounding) patches.push({ op: "SET_ROUNDING", rounding: draft.rounding });
  if (JSON.stringify(original.rules) !== JSON.stringify(draft.rules)) patches.push({ op: "SET_RULES", rules: draft.rules });
  return patches;
}
function ruleFromForm(schema, form) {
  const field = schema.fields.find((f) => f.field_id === form.ruleField);
  if (!field) throw new Error("\u8BF7\u9009\u62E9\u6761\u4EF6\u5B57\u6BB5\u3002");
  let value = form.ruleValue;
  if (value === "") throw new Error("\u8BF7\u586B\u5199\u7528\u4E8E\u6BD4\u8F83\u7684\u503C\u3002");
  if (field.type === "INTEGER") {
    if (!/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error("\u6BD4\u8F83\u503C\u5FC5\u987B\u662F\u5B89\u5168\u6574\u6570\u3002");
    value = Number(value);
  }
  if (field.type === "BOOLEAN") {
    if (!["true", "false"].includes(value)) throw new Error("\u662F\u6216\u5426\u7684\u6BD4\u8F83\u503C\u586B\u5199 true \u6216 false\u3002");
    value = value === "true";
  }
  const condition = { op: "COMPARE", comparator: form.ruleComparator, args: [{ op: "FIELD", field_id: field.field_id }, { op: "CONST", value }] };
  if (form.ruleKind === "REQUIRED_IF") {
    if (!schema.fields.some((f) => f.field_id === form.ruleTarget)) throw new Error("\u8BF7\u9009\u62E9\u9700\u8981\u5FC5\u586B\u7684\u5B57\u6BB5\u3002");
    return { op: "REQUIRED_IF", field_id: form.ruleTarget, args: [condition] };
  }
  return condition;
}

// miniapp/src/issue-review-view.js
var UUID4 = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
var HASH3 = /^[a-f0-9]{64}$/;
function scopedReviewKind(issue) {
  if ((issue == null ? void 0 : issue.field_id) !== null) return null;
  if (issue.record_id && /^RULE_(?:FAILED|EVALUATION)_(?:0|[1-9][0-9]*)$/.test(issue.code)) return "RECORD_RULE";
  if (issue.record_id && issue.code === "DUPLICATE_IDENTITY") return "IDENTITY_GROUP";
  return issue.record_id === null && issue.code === "RECORD_COUNT_CHANGED" ? "BATCH_COUNT" : null;
}
function reviewIssueRows(rows) {
  return rows.map((i) => __spreadProps(__spreadValues({}, i), { canScopeReview: !!scopedReviewKind(i), scopeLabel: i.record_id ? "\u8BB0\u5F55\u7EA7\u95EE\u9898" : "\u6574\u6279\u8303\u56F4\u95EE\u9898" }));
}
function clearIssueReviewPreview(page) {
  var _a3;
  page.reviewEpoch = ((_a3 = page.reviewEpoch) != null ? _a3 : 0) + 1;
  page.setData({ reviewPreview: null, reviewAcknowledged: false });
}
function validReviewText(text) {
  if (typeof text !== "string" || !text.trim() || text.length > 2e3 || Array.from(text).length > 1e3 || text.includes("\0")) throw new Error("\u8BF7\u586B\u5199\u660E\u786E\u590D\u6838\u8BF4\u660E\uFF0C\u6700\u591A1000\u5B57\uFF0C\u4E0D\u5305\u542B\u7A7A\u5B57\u7B26\u3002");
  canonical(text);
  return text;
}
function reviewContextView(data, run, issue, schema) {
  const kind2 = scopedReviewKind(issue);
  if ((data == null ? void 0 : data.protocol) !== "P07-ISSUE-REVIEW-CONTEXT-1" || data.run_id !== run.run_id || !UUID4.test(data.result_id) || data.result_version !== run.result_version || data.issue_id !== issue.issue_id || data.issue_code !== issue.code || data.kind !== kind2 || !HASH3.test(data.context_sha256) || data.binding_sha256 !== digestText(canonical(schema)) || data.original_issue_status !== "OPEN" || data.original_result_unchanged !== true || data.can_recheck !== true || data.sample_only !== true || !Number.isSafeInteger(data.affected_records) || data.affected_records < 0 || data.affected_records > 1e3 || !Number.isSafeInteger(data.actual_record_count) || data.actual_record_count < 0 || data.actual_record_count > 1e3 || data.affected_records > data.actual_record_count || !Array.isArray(data.field_labels) || data.field_labels.length > 50 || data.field_labels.some((f) => !schema.fields.some((s) => s.field_id === f.field_id && s.label === f.label && s.type === f.type && s.unit === f.unit)) || new Set(data.field_labels.map((f) => f.field_id)).size !== data.field_labels.length || !Array.isArray(data.sample_records) || data.sample_records.length > 5 || data.sample_records.length > data.affected_records || new Set(data.sample_records.map((r) => r.record_id)).size !== data.sample_records.length) throw new Error("\u590D\u6838\u4E0A\u4E0B\u6587\u4E0E\u539F\u7ED3\u679C\u7248\u672C\u3001\u95EE\u9898\u6216\u89C4\u8303\u4E0D\u7B26\u3002");
  if (kind2 === "RECORD_RULE" && (data.affected_records !== 1 || typeof data.rule_description !== "string" || !data.rule_description.length) || kind2 === "IDENTITY_GROUP" && data.affected_records < 2 || kind2 === "BATCH_COUNT" && (data.affected_records !== data.actual_record_count || !Number.isSafeInteger(data.expected_record_count) || data.expected_record_count < 0 || data.expected_record_count > 1e3 || data.expected_record_count === data.actual_record_count)) throw new Error("\u590D\u6838\u5F71\u54CD\u8303\u56F4\u4E0D\u53EF\u6838\u5BF9\u3002");
  const sampleRows = data.sample_records.map((r) => {
    if (!UUID4.test(r.record_id) || !Number.isSafeInteger(r.ordinal) || r.ordinal < 0 || !Array.isArray(r.fields)) throw new Error("\u590D\u6838\u5B9A\u4F4D\u6837\u672C\u4E0D\u53EF\u6838\u5BF9\u3002");
    return { id: r.record_id, ordinal: r.ordinal, values: data.field_labels.map((f) => {
      var _a3;
      const v = r.fields.find((v2) => v2.field_id === f.field_id);
      if (!v || !(v.typed_value === null || typeof v.typed_value === "string" || typeof v.typed_value === "boolean" || Number.isSafeInteger(v.typed_value))) throw new Error("\u590D\u6838\u5B57\u6BB5\u6837\u672C\u4E0D\u53EF\u6838\u5BF9\u3002");
      return { id: f.field_id, label: f.label, value: v.typed_value === null ? "\u2014" : String(v.typed_value), unit: (_a3 = f.unit) != null ? _a3 : "" };
    }) };
  });
  return __spreadProps(__spreadValues({}, data), { kindLabel: kind2 === "RECORD_RULE" ? "\u8DE8\u5B57\u6BB5\u89C4\u5219\u590D\u6838" : kind2 === "IDENTITY_GROUP" ? "\u540C\u952E\u8BB0\u5F55\u7EC4\u590D\u6838" : "\u6574\u6279\u6761\u6570\u590D\u6838", fieldSummary: data.field_labels.map((f) => f.label).join("\u3001") || "\u89C4\u5219\u65E0\u5B57\u6BB5\u4F9D\u8D56", sampleRows, contextShort: data.context_sha256.slice(0, 12) });
}
function reviewRequest(data, run, issue, session) {
  const c = data.reviewContext;
  if (!c || c.issue_id !== (issue == null ? void 0 : issue.issue_id) || c.run_id !== (run == null ? void 0 : run.run_id) || c.result_version !== (run == null ? void 0 : run.result_version) || !UUID4.test(session == null ? void 0 : session.session_id) || session.status !== "READY_FOR_INPUT") throw new Error("\u8BF7\u5148\u8BFB\u53D6\u539F\u95EE\u9898\u8303\u56F4\uFF0C\u660E\u786E\u51C6\u5907\u65B0\u8C03\u6574\u4F1A\u8BDD\u5E76\u7B49\u5F85\u5B8C\u6574\u5C31\u7EEA\u3002");
  return { issue_id: issue.issue_id, expected_result_version: run.result_version, new_session_id: session.session_id, context_sha256: c.context_sha256, instruction: validReviewText(data.reviewText) };
}
function reviewPreviewView(data, request2, run, issue, schema) {
  var _a3;
  const c = reviewContextView(data == null ? void 0 : data.context, run, issue, schema), p = data == null ? void 0 : data.preview;
  if (data.protocol !== "P07-ISSUE-REVIEW-1" || data.new_session_id !== request2.new_session_id || data.request_sha256 !== digestText(canonical(request2)) || !HASH3.test(data.scope_sha256) || data.instruction !== request2.instruction || c.context_sha256 !== request2.context_sha256 || data.original_issue_status !== "OPEN" || data.original_result_unchanged !== true || data.requires_new_analysis !== true || !UUID4.test(p == null ? void 0 : p.preview_id) || !HASH3.test(p == null ? void 0 : p.preview_hash) || p.affected_records !== c.affected_records || p.will_reserve_rounds !== 0 || p.billing_class !== "USER_REVISION" || !Number.isFinite(Date.parse(p.expires_at)) || Date.parse(p.expires_at) <= Date.now() || !Array.isArray((_a3 = p.impact) == null ? void 0 : _a3.changed_field_ids) || p.impact.changed_field_ids.length || p.impact.requires_recompute !== true || !Array.isArray(p.impact.affected_record_ids) || p.impact.affected_record_ids.length !== c.affected_records || new Set(p.impact.affected_record_ids).size !== c.affected_records || p.impact.affected_record_ids.some((id) => !UUID4.test(id)) || c.sample_records.some((r) => !p.impact.affected_record_ids.includes(r.record_id))) throw new Error("\u590D\u6838\u9884\u89C8\u4E0E\u5F53\u524D\u8BF4\u660E\u3001\u8303\u56F4\u6216\u65B0\u4F1A\u8BDD\u4E0D\u7B26\u3002");
  return __spreadProps(__spreadValues({}, data), { request: request2, context: c, scopeShort: data.scope_sha256.slice(0, 12) });
}

// miniapp/src/bulk-decision-view.js
var UUID5 = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
var HASH4 = /^[a-f0-9]{64}$/;
function clearBulkPreview(page) {
  var _a3;
  page.bulkEpoch = ((_a3 = page.bulkEpoch) != null ? _a3 : 0) + 1;
  page.setData({ bulkPreview: null, bulkAcknowledged: false });
}
function bulkRequest(data, run, schema, session) {
  var _a3, _b2, _c, _d;
  if (!data.queryReceipt || !data.queryApplied || data.queryDirty || data.recordColumnsOpen) throw new Error("\u8BF7\u5148\u5E94\u7528\u641C\u7D22\u6761\u4EF6\u5E76\u5173\u95ED\u9009\u5217\u9762\u677F\uFF0C\u518D\u6838\u5BF9\u5B8C\u6574\u6279\u91CF\u8303\u56F4\u3002");
  if (!data.bulkOption || !["USER_VALUE", "KEEP_UNRESOLVED"].includes(data.bulkAction) || !UUID5.test(session == null ? void 0 : session.session_id) || session.status !== "READY_FOR_INPUT") throw new Error("\u8BF7\u5148\u9009\u62E9\u95EE\u9898\u7C7B\u578B\u3001\u52A8\u4F5C\uFF0C\u5E76\u7B49\u5F85\u65B0\u8C03\u6574\u4F1A\u8BDD\u5B8C\u6574\u5C31\u7EEA\u3002");
  const filters = data.queryApplied, query = { result_version: run.result_version, text: (_a3 = filters.text) != null ? _a3 : "", disposition: filters.disposition === "ALL" ? null : filters.disposition, fields: (_b2 = filters.fields) != null ? _b2 : null, search_field_id: (_c = filters.search_field_id) != null ? _c : null, record_id: (_d = filters.record_id) != null ? _d : null }, request2 = { new_session_id: session.session_id, query, query_sha256: data.queryReceipt.query_sha256, field_id: data.bulkOption.field_id, issue_code: data.bulkOption.code, action: data.bulkAction };
  if (request2.action === "USER_VALUE") {
    const field = schema.fields.find((f) => f.field_id === request2.field_id);
    if (!field || field.value_rule) throw new Error("\u8BA1\u7B97\u8F93\u51FA\u4E0D\u80FD\u76F4\u63A5\u8986\u76D6\uFF0C\u8BF7\u4FEE\u6539\u4F9D\u8D56\u6216\u539F\u89C4\u8303\u3002");
    let value = data.bulkValue;
    if (typeof value !== "string" || !value.trim() || value.length > 1e3) throw new Error("\u8BF7\u8F93\u5165\u660E\u786E\u7684\u540C\u4E00\u8865\u5145\u503C\uFF0C\u6700\u591A1000\u5B57\uFF1B\u4E0D\u80FD\u628A\u7A7A\u503C\u5F53\u96F6\u3002");
    if (field.type === "INTEGER") {
      if (!/^-?(?:0|[1-9][0-9]*)$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error("\u8BF7\u8F93\u5165\u7CBE\u786E\u7684\u5B89\u5168\u6574\u6570\u3002");
      value = Number(value);
    }
    if (field.type === "BOOLEAN") {
      if (!["true", "false"].includes(value)) throw new Error("\u5E03\u5C14\u5B57\u6BB5\u8BF7\u586B\u5199 true \u6216 false\u3002");
      value = value === "true";
    }
    request2.user_value = value;
  }
  canonical(request2);
  return request2;
}
function bulkPreviewView(reply, request2, run, receipt) {
  const number2 = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 1e3;
  if ((reply == null ? void 0 : reply.protocol) !== "P07-BULK-DECISION-1" || reply.run_id !== run.run_id || reply.result_id !== receipt.result_id || reply.result_version !== run.result_version || reply.new_session_id !== request2.new_session_id || reply.query_sha256 !== request2.query_sha256 || reply.request_sha256 !== digestText(canonical(request2)) || !HASH4.test(reply.scope_sha256) || reply.field_id !== request2.field_id || reply.issue_code !== request2.issue_code || reply.action !== request2.action || reply.scope_kind !== "ALL_MATCHING_RECORDS" || reply.original_result_unchanged !== true || reply.sample_only !== true || !number2(reply.matched_records) || !number2(reply.affected_records) || !number2(reply.exception_records) || reply.matched_records !== receipt.matched_records || reply.matched_records !== reply.affected_records + reply.exception_records || !Array.isArray(reply.exception_summary) || reply.exception_summary.length > 20 || reply.exception_summary.some((s) => typeof s.reason !== "string" || !number2(s.count)) || reply.exception_summary.reduce((n, s) => n + s.count, 0) !== reply.exception_records || !Array.isArray(reply.sample_records) || reply.sample_records.length > 5 || reply.sample_records.some((r) => !UUID5.test(r.record_id) || !Number.isSafeInteger(r.ordinal) || r.ordinal < 0)) throw new Error("\u6279\u91CF\u5F71\u54CD\u56DE\u6267\u4E0E\u5F53\u524D\u5B8C\u6574\u8303\u56F4\u6216\u52A8\u4F5C\u4E0D\u7B26\uFF0C\u672A\u4FDD\u7559\u6279\u51C6\u3002");
  const preview = reply.preview;
  if (reply.affected_records === 0 && preview !== null || reply.affected_records > 0 && (!UUID5.test(preview == null ? void 0 : preview.preview_id) || !HASH4.test(preview == null ? void 0 : preview.preview_hash) || preview.affected_records !== reply.affected_records || preview.billing_class !== "USER_REVISION" || preview.will_reserve_rounds !== 0 || !Number.isFinite(Date.parse(preview.expires_at)) || Date.parse(preview.expires_at) <= Date.now())) throw new Error("\u6279\u91CF\u9884\u89C8\u4E0D\u5B58\u5728\u6216\u5DF2\u5230\u671F\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u3002");
  return __spreadProps(__spreadValues({}, reply), { request: request2, scopeShort: reply.scope_sha256.slice(0, 12), actionLabel: request2.action === "USER_VALUE" ? "\u4E3A\u5408\u8D44\u683C\u8BB0\u5F55\u63D0\u4F9B\u540C\u4E00\u660E\u786E\u503C" : "\u7EE7\u7EED\u4FDD\u7559\u5F85\u786E\u8BA4", valueLabel: request2.action === "USER_VALUE" ? String(request2.user_value) : "\u4E0D\u8865\u503C\u3001\u4E0D\u5173\u95ED\u95EE\u9898" });
}

// miniapp/src/bulk-decision-actions.js
var UUID6 = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
async function refreshBulkSession(page) {
  var _a3, _b2, _c, _d;
  if (state.reworkSession && state.reworkForRun === ((_a3 = state.run) == null ? void 0 : _a3.run_id)) {
    const owner = state.accountId, run = state.run, sessionId = state.reworkSession.session_id, epoch = page.bulkEpoch;
    const current = await api("/agent-sessions/" + sessionId);
    if (owner !== state.accountId || (run == null ? void 0 : run.run_id) !== ((_b2 = state.run) == null ? void 0 : _b2.run_id) || (run == null ? void 0 : run.result_version) !== ((_c = state.run) == null ? void 0 : _c.result_version) || sessionId !== ((_d = state.reworkSession) == null ? void 0 : _d.session_id) || epoch !== page.bulkEpoch) return;
    state.reworkSession = current;
    page.setData({ reworkReady: state.reworkSession.status === "READY_FOR_INPUT", reworkPhase: state.reworkSession.status === "INITIALIZING" ? "\u65B0\u8C03\u6574\u4F1A\u8BDD\u6B63\u5728\u5B8C\u6574\u9884\u8F7D\uFF0C\u8BF7\u7B49\u5F85\u3002" : state.reworkSession.status === "READY_FOR_INPUT" ? "\u65B0\u8C03\u6574\u4F1A\u8BDD\u5DF2\u5C31\u7EEA\uFF1B\u539F\u7ED3\u679C\u4E0D\u4F1A\u76F4\u63A5\u4FEE\u6539\u3002" : "\u539F\u8C03\u6574\u4F1A\u8BDD\u4E0D\u53EF\u7EE7\u7EED\uFF0C\u8BF7\u91CD\u65B0\u51C6\u5907\u3002" });
  } else page.setData({ reworkReady: false, reworkPhase: "\u5148\u660E\u786E\u51C6\u5907\u65B0\u8C03\u6574\u4F1A\u8BDD\uFF0C\u5B8C\u6574\u5C31\u7EEA\u540E\u624D\u53EF\u63D0\u4EA4\u9884\u89C8\u3002" });
}
async function transportWrite(page, action, path2, body) {
  const result = await businessTransport(path2, "POST", body, page.key(action));
  page.done(action);
  return result;
}
async function bulkDecisionAction(action, id) {
  var _a3, _b2, _c, _d, _e, _f, _g, _h, _i, _j;
  if (action === "bulk-open") {
    if (!((_a3 = state.run) == null ? void 0 : _a3.result_version) || !this.data.queryReceipt) throw new Error("\u8BF7\u5148\u8BFB\u53D6\u5DF2\u4FDD\u5B58\u7ED3\u679C\u3002");
    clearBulkPreview(this);
    const epoch = this.bulkEpoch, owner = state.accountId, run = state.run;
    const options2 = await businessTransport("/runs/" + run.run_id + "/bulk-decision-options?result_version=" + run.result_version);
    if (epoch !== this.bulkEpoch || owner !== state.accountId || run.run_id !== ((_b2 = state.run) == null ? void 0 : _b2.run_id) || run.result_version !== ((_c = state.run) == null ? void 0 : _c.result_version)) return true;
    if ((options2 == null ? void 0 : options2.protocol) !== "P07-BULK-OPTIONS-1" || options2.run_id !== run.run_id || options2.result_version !== run.result_version || !Array.isArray(options2.options) || options2.options.length > 200 || options2.options.some((o) => typeof o.option_id !== "string" || typeof o.code !== "string" || !state.resultSchema.fields.some((f) => f.field_id === o.field_id))) throw new Error("\u6279\u91CF\u95EE\u9898\u7C7B\u578B\u4E0D\u53EF\u6838\u5BF9\u3002");
    this.setData({ bulkOpen: true, bulkOptions: options2.options, bulkOption: null, bulkAction: "", bulkValue: "" });
    await refreshBulkSession(this);
    return true;
  }
  if (action === "bulk-close") {
    clearBulkPreview(this);
    this.setData({ bulkOpen: false, bulkOptions: [], bulkOption: null, bulkAction: "", bulkValue: "" });
    return true;
  }
  if (action === "bulk-option") {
    const option = this.data.bulkOptions.find((o) => o.option_id === id);
    if (!option) throw new Error("\u8BF7\u9009\u62E9\u5F53\u524D\u7ED3\u679C\u7684\u95EE\u9898\u7C7B\u578B\u3002");
    clearBulkPreview(this);
    this.setData({ bulkOption: option });
    return true;
  }
  if (action === "bulk-user" || action === "bulk-keep") {
    clearBulkPreview(this);
    this.setData({ bulkAction: action === "bulk-user" ? "USER_VALUE" : "KEEP_UNRESOLVED" });
    return true;
  }
  if (action === "bulk-ack") {
    if (!this.data.bulkPreview) throw new Error("\u8BF7\u5148\u6838\u5BF9\u5B8C\u6574\u6279\u91CF\u5F71\u54CD\u3002");
    this.setData({ bulkAcknowledged: !this.data.bulkAcknowledged });
    return true;
  }
  if (action === "bulk-preview") {
    await refreshBulkSession(this);
    const run = state.run, owner = state.accountId, receipt = this.data.queryReceipt, request2 = bulkRequest(this.data, run, state.resultSchema, state.reworkSession);
    clearBulkPreview(this);
    const epoch = this.bulkEpoch;
    const result = await transportWrite(this, "bulk-preview", "/runs/" + run.run_id + "/bulk-decision-previews", request2);
    if (epoch !== this.bulkEpoch || owner !== state.accountId || run.run_id !== ((_d = state.run) == null ? void 0 : _d.run_id) || run.result_version !== ((_e = state.run) == null ? void 0 : _e.result_version) || receipt.query_sha256 !== ((_f = this.data.queryReceipt) == null ? void 0 : _f.query_sha256)) return true;
    this.setData({ bulkPreview: bulkPreviewView(result, request2, run, receipt), bulkAcknowledged: false });
    return true;
  }
  if (action === "bulk-submit") {
    const p = this.data.bulkPreview;
    if (!(p == null ? void 0 : p.preview) || !this.data.bulkAcknowledged) throw new Error("\u8BF7\u5148\u6838\u5BF9\u5B8C\u6574\u9884\u89C8\u5E76\u660E\u786E\u627F\u8BA4\u4F8B\u5916\u672A\u5904\u7406\u3002");
    const request2 = bulkRequest(this.data, state.run, state.resultSchema, state.reworkSession);
    if (digestText(canonical(request2)) !== p.request_sha256 || Date.parse(p.preview.expires_at) <= Date.now()) throw new Error("\u8303\u56F4\u3001\u52A8\u4F5C\u6216\u4F1A\u8BDD\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8\u3002");
    const owner = state.accountId, runId = state.run.run_id, version = state.run.result_version, epoch = this.bulkEpoch;
    if (!await confirm("\u786E\u8BA4\u5B89\u6392 " + p.affected_records + " \u6761\u8BB0\u5F55\u7684\u65B0\u6D41\u7A0B", "\u5B8C\u6574\u5339\u914D " + p.matched_records + " \u6761\uFF0C\u5176\u4E2D " + p.exception_records + " \u6761\u4F8B\u5916\u4E0D\u4F1A\u5E94\u7528\u672C\u52A8\u4F5C\u3002\u53EA\u5B89\u6392\u65B0\u4F1A\u8BDD\uFF1B\u4ECD\u9700\u91CD\u4F20\u5FC5\u8981\u539F\u4EF6\u3001\u5B8C\u6574\u5206\u6790\u3001\u786E\u8BA4\u548C\u4F30\u8D39\u3002\u539F\u7ED3\u679C\u4E0D\u53D8\uFF0C\u4E0D\u76F4\u63A5\u751F\u4EA7\u6216\u6536\u6B3E\u3002", "\u786E\u8BA4\u5B89\u6392\u65B0\u6D41\u7A0B")) return true;
    if (epoch !== this.bulkEpoch || owner !== state.accountId || runId !== ((_g = state.run) == null ? void 0 : _g.run_id) || version !== ((_h = state.run) == null ? void 0 : _h.result_version) || pendingRecovery()) throw new Error("\u5F53\u524D\u4E0A\u4E0B\u6587\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u3002");
    const result = await transportWrite(this, "bulk-submit", "/runs/" + runId + "/bulk-decisions", { preview_id: p.preview.preview_id, preview_hash: p.preview.preview_hash, expected_result_version: version, new_session_id: p.new_session_id, scope_sha256: p.scope_sha256, affected_records: p.affected_records, exceptions_acknowledged: true, confirm: true });
    if (!UUID6.test(result == null ? void 0 : result.new_session_id) || result.new_session_id !== p.new_session_id || !UUID6.test(result.revision_intent_id) || result.requires_seven_step_flow !== true) throw new Error("\u539F\u6279\u91CF\u63D0\u4EA4\u56DE\u6267\u4E0D\u53EF\u6838\u5BF9\uFF0C\u8BF7\u67E5\u8BE2\u539F\u52A8\u4F5C\u3002");
    if (epoch !== this.bulkEpoch || owner !== state.accountId || runId !== ((_i = state.run) == null ? void 0 : _i.run_id) || version !== ((_j = state.run) == null ? void 0 : _j.result_version)) return true;
    clearDraft(true);
    state.session = await api("/agent-sessions/" + result.new_session_id);
    remember();
    clearBulkPreview(this);
    this.setData({ bulkOpen: false });
    await navigate("MP01");
    return true;
  }
  return false;
}

// miniapp/src/issue-review-actions.js
async function refreshIssueReview(page) {
  var _a3, _b2, _c, _d, _e, _f;
  const issue = state.selectedIssue, run = state.run, owner = state.accountId, key = run.run_id + ":" + run.result_version + ":" + issue.issue_id;
  if (!scopedReviewKind(issue)) throw new Error("\u6B64\u95EE\u9898\u8BF7\u6309\u5B57\u6BB5\u51B3\u5B9A\u6216\u8054\u7CFB\u652F\u6301\u6838\u5BF9\u3002");
  if (page.reviewKey !== key) {
    clearIssueReviewPreview(page);
    page.setData({ reviewContext: null, reviewText: "" });
    page.reviewKey = null;
  }
  const epoch = page.reviewEpoch;
  let data;
  try {
    data = await businessTransport("/runs/" + run.run_id + "/issues/" + issue.issue_id + "/review-context?result_version=" + run.result_version);
  } catch (error) {
    if (!(epoch === page.reviewEpoch && owner === state.accountId && ((_a3 = state.run) == null ? void 0 : _a3.run_id) === run.run_id && ((_b2 = state.run) == null ? void 0 : _b2.result_version) === run.result_version && ((_c = state.selectedIssue) == null ? void 0 : _c.issue_id) === issue.issue_id) && Number.isInteger(error.httpStatus)) return;
    throw error;
  }
  if (epoch !== page.reviewEpoch || owner !== state.accountId || ((_d = state.run) == null ? void 0 : _d.run_id) !== run.run_id || ((_e = state.run) == null ? void 0 : _e.result_version) !== run.result_version || ((_f = state.selectedIssue) == null ? void 0 : _f.issue_id) !== issue.issue_id) return;
  const view = reviewContextView(data, run, issue, state.resultSchema);
  if (page.data.reviewPreview && page.data.reviewPreview.context.context_sha256 !== view.context_sha256) clearIssueReviewPreview(page);
  page.reviewKey = key;
  page.setData({ reviewContext: view });
  await refreshBulkSession(page);
}
async function write(page, action, path2, body) {
  const r = await businessTransport(path2, "POST", body, page.key(action));
  page.done(action);
  return r;
}
async function issueReviewAction(action) {
  var _a3, _b2, _c, _d, _e, _f, _g, _h, _i, _j, _k;
  if (action === "review-rule-toggle") {
    this.setData({ reviewRuleOpen: !this.data.reviewRuleOpen });
    return true;
  }
  if (action === "review-cancel") {
    clearIssueReviewPreview(this);
    this.setData({ reviewText: "" });
    return true;
  }
  if (action === "review-ack") {
    if (!this.data.reviewPreview) throw new Error("\u8BF7\u5148\u6838\u5BF9\u590D\u6838\u5F71\u54CD\u4E0E\u539F\u95EE\u9898\u72B6\u6001\u3002");
    this.setData({ reviewAcknowledged: !this.data.reviewAcknowledged });
    return true;
  }
  if (action === "review-preview") {
    await refreshBulkSession(this);
    if (state.reworkForRun !== ((_a3 = state.run) == null ? void 0 : _a3.run_id)) throw new Error("\u65B0\u4F1A\u8BDD\u4E0E\u539F\u7ED3\u679C\u4E0D\u5339\u914D\u3002");
    const run = state.run, issue = state.selectedIssue, owner = state.accountId, request2 = reviewRequest(this.data, run, issue, state.reworkSession);
    clearIssueReviewPreview(this);
    const epoch = this.reviewEpoch;
    let response;
    try {
      response = await write(this, "issue-review-preview", "/runs/" + run.run_id + "/issue-review-previews", request2);
    } catch (error) {
      if ((epoch !== this.reviewEpoch || owner !== state.accountId || run.run_id !== ((_b2 = state.run) == null ? void 0 : _b2.run_id) || run.result_version !== ((_c = state.run) == null ? void 0 : _c.result_version) || issue.issue_id !== ((_d = state.selectedIssue) == null ? void 0 : _d.issue_id)) && Number.isInteger(error.httpStatus)) return true;
      throw error;
    }
    if (epoch !== this.reviewEpoch || owner !== state.accountId || ((_e = state.run) == null ? void 0 : _e.run_id) !== run.run_id || ((_f = state.run) == null ? void 0 : _f.result_version) !== run.result_version || ((_g = state.selectedIssue) == null ? void 0 : _g.issue_id) !== issue.issue_id) return true;
    this.setData({ reviewPreview: reviewPreviewView(response, request2, run, issue, state.resultSchema), reviewAcknowledged: false });
    return true;
  }
  if (action === "review-submit") {
    const p = this.data.reviewPreview;
    if (!p || !this.data.reviewAcknowledged) throw new Error("\u8BF7\u5148\u9884\u89C8\uFF0C\u5E76\u660E\u786E\u627F\u8BA4\u539F\u95EE\u9898\u4FDD\u6301\u5F00\u653E\u3001\u539F\u7ED3\u679C\u4E0D\u53D8\u3002");
    const request2 = reviewRequest(this.data, state.run, state.selectedIssue, state.reworkSession);
    if (digestText(canonical(request2)) !== p.request_sha256 || Date.parse(p.preview.expires_at) <= Date.now()) throw new Error("\u590D\u6838\u8BF4\u660E\u3001\u8303\u56F4\u6216\u4F1A\u8BDD\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8\u3002");
    const owner = state.accountId, run = state.run, epoch = this.reviewEpoch;
    if (!await confirm("\u5B89\u6392 " + p.context.affected_records + " \u6761\u8303\u56F4\u91CD\u65B0\u6838\u5BF9", "\u53EA\u628A\u4F60\u660E\u786E\u586B\u5199\u7684\u8BF4\u660E\u9001\u5165\u65B0\u7684\u5B8C\u6574\u5206\u6790\u3002\u539F\u963B\u65AD\u7EE7\u7EED\u4FDD\u7559\uFF0C\u4E0D\u5220\u9664\u539F\u8BB0\u5F55\uFF0C\u4E0D\u81EA\u52A8\u6539\u4E8B\u5B9E\u6216\u653E\u5BBD\u89C4\u5219\u3002\u65B0\u65B9\u6848\u4ECD\u9700\u91C7\u7528\u3001\u786E\u8BA4\u3001\u4F30\u8D39\u548C\u5B9E\u4ED8\u6838\u9A8C\u3002", "\u786E\u8BA4\u5B89\u6392\u65B0\u5206\u6790")) return true;
    if (owner !== state.accountId || run.run_id !== ((_h = state.run) == null ? void 0 : _h.run_id) || run.result_version !== ((_i = state.run) == null ? void 0 : _i.result_version) || epoch !== this.reviewEpoch || pendingRecovery()) throw new Error("\u4E0A\u4E0B\u6587\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u539F\u52A8\u4F5C\u3002");
    const r = await write(this, "issue-review-submit", "/runs/" + run.run_id + "/issue-reviews", { preview_id: p.preview.preview_id, preview_hash: p.preview.preview_hash, expected_result_version: run.result_version, new_session_id: p.new_session_id, scope_sha256: p.scope_sha256, affected_records: p.context.affected_records, original_result_unchanged_acknowledged: true, confirm: true });
    if (r.new_session_id !== p.new_session_id || r.requires_seven_step_flow !== true) throw new Error("\u539F\u590D\u6838\u63D0\u4EA4\u56DE\u6267\u4E0D\u53EF\u6838\u5BF9\uFF0C\u8BF7\u67E5\u8BE2\u539F\u52A8\u4F5C\u3002");
    if (owner !== state.accountId || run.run_id !== ((_j = state.run) == null ? void 0 : _j.run_id) || run.result_version !== ((_k = state.run) == null ? void 0 : _k.result_version) || epoch !== this.reviewEpoch) return true;
    clearDraft(true);
    state.session = await api("/agent-sessions/" + r.new_session_id);
    state.draftMode = "PROVIDED";
    remember();
    clearIssueReviewPreview(this);
    await navigate("MP01");
    return true;
  }
  return false;
}

// miniapp/src/record-query-view.js
var UUID7 = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
var HASH5 = /^[a-f0-9]{64}$/;
var safeInt = (x, min, max) => Number.isSafeInteger(x) && x >= min && x <= max;
var recordDispositions = [{ id: "ALL", label: "\u5168\u90E8" }, { id: "ACCEPTED", label: "\u901A\u8FC7" }, { id: "NEEDS_REVIEW", label: "\u5F85\u786E\u8BA4" }, { id: "EXCLUDED", label: "\u5DF2\u6392\u9664" }];
function recordQueryScope(runId, resultId, bindingHash, request2, selected) {
  var _a3, _b2, _c, _d;
  return { protocol: "P07-RECORD-QUERY-1", run_id: runId, result_id: resultId, result_version: request2.result_version, binding_sha256: bindingHash, text: (_a3 = request2.text) != null ? _a3 : "", disposition: (_b2 = request2.disposition) != null ? _b2 : null, selected_fields: selected, search_field_id: (_c = request2.search_field_id) != null ? _c : null, record_id: (_d = request2.record_id) != null ? _d : null };
}
function queryBody(version, filters = {}, cursor) {
  var _a3, _b2, _c, _d;
  const text = (_a3 = filters.text) != null ? _a3 : "";
  if (typeof text !== "string" || Array.from(text).length > 100 || text.includes("\0")) throw new Error("\u641C\u7D22\u6700\u591A100\u4E2A\u5B57\u7B26\uFF0C\u4E14\u4E0D\u80FD\u5305\u542B\u7A7A\u5B57\u7B26\u3002");
  canonical(text);
  if (!safeInt(version, 1, Number.MAX_SAFE_INTEGER) || !recordDispositions.some((d) => {
    var _a4;
    return d.id === ((_a4 = filters.disposition) != null ? _a4 : "ALL");
  })) throw new Error("\u7ED3\u679C\u7248\u672C\u6216\u7B5B\u9009\u72B6\u6001\u4E0D\u53EF\u6838\u5BF9\u3002");
  const fields = (_b2 = filters.fields) != null ? _b2 : null;
  if (fields !== null && (!Array.isArray(fields) || !fields.length || fields.length > 50 || new Set(fields).size !== fields.length || fields.some((id) => typeof id !== "string" || !id.length || id.length > 200))) throw new Error("\u81F3\u5C11\u9009\u62E9\u4E00\u4E2A\u5B57\u6BB5\uFF0C\u5B57\u6BB5\u4E0D\u80FD\u91CD\u590D\u3002");
  return __spreadValues({ result_version: version, text, disposition: filters.disposition && filters.disposition !== "ALL" ? filters.disposition : null, fields, search_field_id: (_c = filters.search_field_id) != null ? _c : null, record_id: (_d = filters.record_id) != null ? _d : null, limit: 20 }, cursor ? { cursor } : {});
}
function recordQueryView(data, run, schema, request2, previous) {
  var _a3;
  const all = [...schema.fields].sort((a, b) => a.order - b.order).map((f) => f.field_id), selected = all.filter((id) => request2.fields === null || request2.fields.includes(id)), binding = digestText(canonical(schema));
  if ((data == null ? void 0 : data.protocol) !== "P07-RECORD-QUERY-1" || !UUID7.test(data.run_id) || data.run_id !== run.run_id || !UUID7.test(data.result_id) || data.result_version !== request2.result_version || data.result_version !== run.result_version || data.binding_sha256 !== binding || !HASH5.test(data.query_sha256) || data.match_mode !== "EXACT_LITERAL_SUBSTRING_V1" || data.search_scope !== "RAW_AND_TYPED_SCALARS" || data.search_field_id !== request2.search_field_id || canonical(data.selected_fields) !== canonical(selected) || !safeInt(data.matched_records, 0, 1e3) || !Array.isArray(data.records) || data.records.length > request2.limit || !(data.next_cursor === null || typeof data.next_cursor === "string" && data.next_cursor.length > 0 && data.next_cursor.length <= 3e3)) throw new Error("\u8BB0\u5F55\u67E5\u8BE2\u56DE\u6267\u4E0E\u5F53\u524D\u7ED3\u679C\u6216\u8303\u56F4\u4E0D\u7B26\uFF0C\u8BF7\u91CD\u65B0\u67E5\u8BE2\u3002");
  const expected = digestText(canonical(recordQueryScope(run.run_id, data.result_id, binding, request2, selected)));
  if (expected !== data.query_sha256) throw new Error("\u8BB0\u5F55\u67E5\u8BE2\u6761\u4EF6\u6458\u8981\u4E0D\u7B26\uFF0C\u672A\u6DF7\u5165\u65E7\u9875\u9762\u3002");
  const counts = data.counts;
  if (!counts || !["total_candidates", "accepted", "needs_review", "excluded", "issue_count"].every((k) => safeInt(counts[k], 0, Number.MAX_SAFE_INTEGER)) || counts.total_candidates > 1e3 || counts.total_candidates !== counts.accepted + counts.needs_review + counts.excluded || data.matched_records > counts.total_candidates) throw new Error("\u5339\u914D\u6761\u6570\u548C\u539F\u6279\u6B21\u603B\u6570\u4E0D\u5B88\u6052\u3002");
  if (previous && (previous.query_sha256 !== data.query_sha256 || previous.result_id !== data.result_id || previous.matched_records !== data.matched_records || canonical(previous.selected_fields) !== canonical(selected))) throw new Error("\u5206\u9875\u67E5\u8BE2\u8303\u56F4\u53D8\u5316\uFF0C\u8BF7\u4ECE\u7B2C\u4E00\u9875\u91CD\u65B0\u67E5\u8BE2\u3002");
  let after = (_a3 = previous == null ? void 0 : previous.lastOrdinal) != null ? _a3 : -1;
  const records = data.records.map((r) => {
    if (!UUID7.test(r.record_id) || !safeInt(r.ordinal, 0, Number.MAX_SAFE_INTEGER) || r.ordinal <= after || !recordDispositions.some((d) => d.id !== "ALL" && d.id === r.disposition) || request2.disposition !== null && r.disposition !== request2.disposition || request2.record_id !== null && r.record_id !== request2.record_id || !Array.isArray(r.fields) || canonical(r.fields.map((f) => f.field_id)) !== canonical(selected) || !Array.isArray(r.issue_ids) || r.issue_ids.some((id) => !UUID7.test(id))) throw new Error("\u8BB0\u5F55\u9875\u6709\u91CD\u590D\u3001\u9519\u5E8F\u6216\u9519\u8BEF\u5B57\u6BB5\u3002");
    after = r.ordinal;
    const values2 = r.fields.map((f) => {
      if (!(f.typed_value === null || typeof f.typed_value === "string" || typeof f.typed_value === "boolean" || Number.isSafeInteger(f.typed_value))) throw new Error("\u8BB0\u5F55\u503C\u4E0D\u53EF\u6838\u5BF9\u3002");
      return { id: f.field_id, label: schema.fields.find((x) => x.field_id === f.field_id).label, value: f.typed_value === null ? "\u2014" : String(f.typed_value), status: f.status, evidence: f.evidence_ids };
    });
    return __spreadProps(__spreadValues({}, r), { values: values2, keyValues: values2.slice(0, 5), moreFields: values2.length > 5 });
  });
  if (new Set(records.map((r) => r.record_id)).size !== records.length || data.next_cursor !== null && !records.length) throw new Error("\u8BB0\u5F55\u5206\u9875\u4E0D\u53EF\u7EE7\u7EED\uFF0C\u672A\u4FDD\u5B58\u65E7\u6E38\u6807\u3002");
  return { records, counts, queryReceipt: { query_sha256: data.query_sha256, result_id: data.result_id, result_version: data.result_version, matched_records: data.matched_records, selected_fields: selected, lastOrdinal: after }, matchedRecords: data.matched_records, nextCursor: data.next_cursor, selectedColumns: selected.length };
}

// miniapp/src/record-query-actions.js
var fieldOrder = () => [...state.resultSchema.fields].sort((a, b) => a.order - b.order);
function resetRecordQuery(page) {
  var _a3;
  clearBulkPreview(page);
  page.setData({ bulkOpen: false, bulkOptions: [], bulkOption: null, bulkAction: "", bulkValue: "" });
  page.recordQueryEpoch = ((_a3 = page.recordQueryEpoch) != null ? _a3 : 0) + 1;
  page.recordQueryKey = null;
  page.setData({ queryText: "", queryDisposition: "ALL", querySearchField: null, querySearchLabel: "\u5168\u90E8\u5B57\u6BB5", queryApplied: null, queryReceipt: null, queryDirty: false, recordColumnsOpen: false, recordColumnDraft: [], recordColumnViews: [], recordSearchFields: [], searchFieldsOpen: false, selectedColumnLabels: "", matchedRecords: null, selectedColumns: 0, nextCursor: null, records: [], counts: null, expandedRecord: "" });
}
async function loadRecordQuery(page, filters, append = false) {
  var _a3, _b2, _c, _d, _e, _f, _g, _h;
  const owner = state.accountId, run = state.run, schema = state.resultSchema;
  if (!(run == null ? void 0 : run.result_version) || !schema) throw new Error("\u8BF7\u9009\u62E9\u5DF2\u4FDD\u5B58\u7684\u5B8C\u6574\u7ED3\u679C\u7248\u672C\u3002");
  const epoch = page.recordQueryEpoch = ((_a3 = page.recordQueryEpoch) != null ? _a3 : 0) + 1, key = run.run_id + ":" + run.result_version, previous = append ? page.data.queryReceipt : null, old = append ? page.data.records : [];
  const request2 = queryBody(run.result_version, filters, append ? page.data.nextCursor : void 0);
  if (append && !page.data.nextCursor) return;
  let response;
  try {
    response = await queryRecords(run.run_id, request2);
  } catch (error) {
    const current = epoch === page.recordQueryEpoch && state.accountId === owner && ((_b2 = state.run) == null ? void 0 : _b2.run_id) === run.run_id && ((_c = state.run) == null ? void 0 : _c.result_version) === run.result_version;
    if (!current && Number.isInteger(error.httpStatus)) return;
    if (current && [401, 403, 404, 410].includes(error.httpStatus)) resetRecordQuery(page);
    throw error;
  }
  if (epoch !== page.recordQueryEpoch || state.accountId !== owner || ((_d = state.run) == null ? void 0 : _d.run_id) !== run.run_id || ((_e = state.run) == null ? void 0 : _e.result_version) !== run.result_version || state.resultSchema !== schema) return;
  const view = recordQueryView(response, run, schema, request2, previous), records = append ? [...old, ...view.records] : view.records;
  if (new Set(records.map((r) => r.record_id)).size !== records.length || records.length > view.matchedRecords || records.length > 1e3) throw new Error("\u8BB0\u5F55\u9875\u5B58\u5728\u91CD\u590D\u6216\u6570\u91CF\u8D85\u51FA\u5F53\u524D\u67E5\u8BE2\uFF0C\u672A\u8FFD\u52A0\u3002");
  if (page.data.bulkPreview && (page.data.bulkPreview.query_sha256 !== view.queryReceipt.query_sha256 || page.data.bulkPreview.result_id !== view.queryReceipt.result_id || page.data.bulkPreview.matched_records !== view.matchedRecords)) clearBulkPreview(page);
  page.recordQueryKey = key;
  page.setData(__spreadProps(__spreadValues({}, view), { records, queryApplied: __spreadValues({}, filters), queryDirty: page.data.queryText !== ((_f = filters.text) != null ? _f : "") || page.data.queryDisposition !== ((_g = filters.disposition) != null ? _g : "ALL") || page.data.querySearchField !== ((_h = filters.search_field_id) != null ? _h : null), selectedColumnLabels: fieldOrder().filter((f) => view.queryReceipt.selected_fields.includes(f.field_id)).map((f) => f.label).join("\u3001"), expandedRecord: "" }));
}
async function refreshRecordQuery(page) {
  var _a3, _b2;
  const key = ((_a3 = state.run) == null ? void 0 : _a3.run_id) + ":" + ((_b2 = state.run) == null ? void 0 : _b2.result_version);
  if (page.recordQueryKey !== key) resetRecordQuery(page);
  page.setData({ recordSearchFields: fieldOrder().map((f) => ({ id: f.field_id, label: f.label })) });
  if (!page.data.queryApplied) {
    const fields = null;
    page.setData({ queryApplied: { text: "", disposition: "ALL", fields, search_field_id: null } });
  }
  await loadRecordQuery(page, page.data.queryApplied);
}
async function recordQueryAction(action, id) {
  var _a3, _b2, _c, _d, _e, _f;
  if (["record-search", "record-reset", "record-disposition", "record-search-field", "record-columns-apply"].includes(action)) clearBulkPreview(this);
  if (action === "record-search") {
    const filters = { text: this.data.queryText, disposition: this.data.queryDisposition, fields: (_b2 = (_a3 = this.data.queryApplied) == null ? void 0 : _a3.fields) != null ? _b2 : null, search_field_id: this.data.querySearchField };
    await loadRecordQuery(this, filters);
    return true;
  }
  if (action === "record-reset") {
    this.setData({ queryText: "", queryDisposition: "ALL", querySearchField: null, querySearchLabel: "\u5168\u90E8\u5B57\u6BB5" });
    await loadRecordQuery(this, { text: "", disposition: "ALL", fields: (_d = (_c = this.data.queryApplied) == null ? void 0 : _c.fields) != null ? _d : null, search_field_id: null });
    return true;
  }
  if (action === "record-disposition") {
    if (!recordDispositions.some((d) => d.id === id)) throw new Error("\u8BB0\u5F55\u72B6\u6001\u7B5B\u9009\u65E0\u6548\u3002");
    this.setData({ queryDisposition: id, queryDirty: true });
    return true;
  }
  if (action === "record-search-fields-toggle") {
    this.setData({ searchFieldsOpen: !this.data.searchFieldsOpen });
    return true;
  }
  if (action === "record-search-field") {
    if (id !== "ALL" && !fieldOrder().some((f) => f.field_id === id)) throw new Error("\u641C\u7D22\u5B57\u6BB5\u4E0D\u5C5E\u4E8E\u5F53\u524D\u89C4\u8303\u3002");
    this.setData({ querySearchField: id === "ALL" ? null : id, querySearchLabel: id === "ALL" ? "\u5168\u90E8\u5B57\u6BB5" : fieldOrder().find((f) => f.field_id === id).label, searchFieldsOpen: false, queryDirty: true });
    return true;
  }
  if (action === "record-columns") {
    const selected = (_f = (_e = this.data.queryReceipt) == null ? void 0 : _e.selected_fields) != null ? _f : fieldOrder().map((f) => f.field_id);
    this.setData({ recordColumnsOpen: true, recordColumnDraft: [...selected], recordColumnViews: fieldOrder().map((f) => ({ id: f.field_id, label: f.label, selected: selected.includes(f.field_id) })) });
    return true;
  }
  if (action === "record-column-toggle") {
    if (!this.data.recordColumnsOpen || !fieldOrder().some((f) => f.field_id === id)) throw new Error("\u8BF7\u5148\u6253\u5F00\u9009\u5217\u9762\u677F\u3002");
    const set = new Set(this.data.recordColumnDraft);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    this.setData({ recordColumnDraft: fieldOrder().filter((f) => set.has(f.field_id)).map((f) => f.field_id), recordColumnViews: fieldOrder().map((f) => ({ id: f.field_id, label: f.label, selected: set.has(f.field_id) })) });
    return true;
  }
  if (action === "record-columns-all") {
    this.setData({ recordColumnDraft: fieldOrder().map((f) => f.field_id), recordColumnViews: fieldOrder().map((f) => ({ id: f.field_id, label: f.label, selected: true })) });
    return true;
  }
  if (action === "record-columns-cancel") {
    this.setData({ recordColumnsOpen: false, recordColumnDraft: [], recordColumnViews: [] });
    return true;
  }
  if (action === "record-columns-apply") {
    if (!this.data.recordColumnDraft.length) throw new Error("\u81F3\u5C11\u4FDD\u7559\u4E00\u4E2A\u663E\u793A\u5B57\u6BB5\u3002");
    const filters = __spreadProps(__spreadValues({}, this.data.queryApplied), { fields: [...this.data.recordColumnDraft] });
    await loadRecordQuery(this, filters);
    this.setData({ recordColumnsOpen: false, recordColumnDraft: [], recordColumnViews: [] });
    return true;
  }
  if (action === "load-more-records") {
    if (this.data.queryApplied) await loadRecordQuery(this, this.data.queryApplied, true);
    return true;
  }
  return false;
}

// miniapp/src/private-schema-view.js
var UUID8 = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
var HASH6 = /^[a-f0-9]{64}$/;
var number = (x) => Number.isSafeInteger(x) && x > 0;
function metadata(v, id) {
  if (!v || v.template_id !== id || !UUID8.test(v.template_version_id) || !number(v.version) || !HASH6.test(v.content_sha256) || !Number.isFinite(Date.parse(v.created_at)) || typeof v.sanitizer_version !== "string" || !(v.name_at_save === null || typeof v.name_at_save === "string") || !(v.copied_from_version_id === null && v.copied_from_sha256 === null || UUID8.test(v.copied_from_version_id) && HASH6.test(v.copied_from_sha256))) throw new Error("\u79C1\u6709\u89C4\u8303\u7248\u672C\u56DE\u6267\u4E0D\u5B8C\u6574\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6\u3002");
  return v;
}
function privateHistoryView(value, id) {
  if (!UUID8.test(id) || (value == null ? void 0 : value.protocol) !== "P07-PRIVATE-SCHEMA-HISTORY-1" || value.template_id !== id || !number(value.head_version) || !number(value.snapshot_version) || value.head_version < value.snapshot_version || !Array.isArray(value.versions) || value.versions.length > 20 || !(value.next_cursor === null || typeof value.next_cursor === "string" && value.next_cursor.length > 0 && value.next_cursor.length <= 3e3)) throw new Error("\u79C1\u6709\u89C4\u8303\u5386\u53F2\u4E0D\u53EF\u6838\u5BF9\u3002");
  let last = value.snapshot_version + 1;
  const rows = value.versions.map((row) => {
    var _a3;
    metadata(row, id);
    if (row.version >= last) throw new Error("\u5386\u53F2\u7248\u672C\u987A\u5E8F\u6216\u5FEB\u7167\u4E0D\u7B26\u3002");
    last = row.version;
    return __spreadProps(__spreadValues({}, row), { title: ((_a3 = row.name_at_save) != null ? _a3 : "\u65E9\u671F\u7248\u672C\u672A\u8BB0\u5F55\u540D\u79F0") + " \xB7 v" + row.version });
  });
  return __spreadProps(__spreadValues({}, value), { versions: rows });
}
function privateVersionView(value, id, versionId) {
  var _a3;
  metadata(value, id);
  if (value.protocol !== "P07-PRIVATE-SCHEMA-VERSION-1" || !UUID8.test(id) || value.template_version_id !== versionId || !number(value.head_version) || value.head_version < value.version || !value.schema || !Array.isArray(value.schema.fields) || digestText(canonical(value.schema)) !== value.content_sha256) throw new Error("\u89C4\u8303\u5B8C\u6574\u5B9A\u4E49\u4E0E\u6240\u9009\u7248\u672C\u6458\u8981\u4E0D\u7B26\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6\u3002");
  const schema = value.schema;
  return __spreadProps(__spreadValues({}, value), { title: ((_a3 = value.name_at_save) != null ? _a3 : "\u65E9\u671F\u7248\u672C\u672A\u8BB0\u5F55\u540D\u79F0") + " \xB7 v" + value.version, fieldDefinitions: schema.fields.map((field) => ({ id: field.field_id, label: field.label, definition: fieldDefinition(field, schema.fields) })), globalDefinition: globalDefinition(schema) });
}
var types = { TEXT: "\u6587\u672C", INTEGER: "\u6574\u6570", DECIMAL: "\u7CBE\u786E\u5C0F\u6570", BOOLEAN: "\u662F\u6216\u5426", ENUM: "\u679A\u4E3E\u9009\u9879", DATE: "\u65E5\u671F", DATETIME: "\u542B\u65F6\u533A\u65F6\u95F4" };
var fieldName = (id, fields) => {
  var _a3, _b2;
  return (_b2 = (_a3 = fields.find((f) => f.field_id === id)) == null ? void 0 : _a3.label) != null ? _b2 : id;
};
var yes = (value) => value ? "\u662F" : "\u5426";
var literal = (value) => value === null ? "\u7A7A\u503C" : typeof value === "boolean" ? value ? "\u662F\uFF08true\uFF09" : "\u5426\uFF08false\uFF09" : typeof value === "string" ? "\u300C" + value + "\u300D" : String(value);
function expression(node, fields, depth = 0) {
  var _a3, _b2;
  if (!node || depth > 32) throw new Error("\u89C4\u5219\u5C42\u7EA7\u4E0D\u53EF\u6838\u5BF9\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6\u3002");
  if (node.op === "FIELD") return "\u5B57\u6BB5\u300C" + fieldName(node.field_id, fields) + "\u300D";
  if (node.op === "CONST") return literal(node.value) + (node.value_type ? "\uFF08" + ((_a3 = types[node.value_type]) != null ? _a3 : node.value_type) + (node.unit ? "\uFF0C\u5355\u4F4D " + node.unit : "\uFF0C\u65E0\u5355\u4F4D") + "\uFF09" : "");
  const args = ((_b2 = node.args) != null ? _b2 : []).map((n) => expression(n, fields, depth + 1));
  if (node.op === "REQUIRED_IF") return "\u5F53 " + args[0] + " \u65F6\uFF0C\u300C" + fieldName(node.field_id, fields) + "\u300D\u5FC5\u586B";
  if (node.op === "COMPARE") {
    const label2 = { EQ: "\u7B49\u4E8E", NE: "\u4E0D\u7B49\u4E8E", GT: "\u5927\u4E8E", GE: "\u5927\u4E8E\u7B49\u4E8E", LT: "\u5C0F\u4E8E", LE: "\u5C0F\u4E8E\u7B49\u4E8E" }[node.comparator];
    if (!label2) throw new Error("\u89C4\u5219\u6BD4\u8F83\u65B9\u5F0F\u4E0D\u53EF\u6838\u5BF9\u3002");
    return "(" + args.join(" " + label2 + " ") + ")";
  }
  const label = { AND: " \u5E76\u4E14 ", OR: " \u6216\u8005 ", DECIMAL_ADD: " \u52A0 ", DECIMAL_SUBTRACT: " \u51CF ", DECIMAL_MULTIPLY: " \u4E58 ", DECIMAL_DIVIDE: " \u9664\u4EE5 " }[node.op];
  if (!label) throw new Error("\u89C4\u5219\u8FD0\u7B97\u4E0D\u53EF\u6838\u5BF9\u3002");
  return "(" + args.join(label) + ")";
}
function fieldDefinition(field, fields) {
  var _a3, _b2;
  const lines = ["\u6570\u636E\u7C7B\u578B\uFF1A" + ((_a3 = types[field.type]) != null ? _a3 : field.type), "\u7B2C " + (field.order + 1) + " \u5217", "\u5FC5\u586B\uFF1A" + yes(field.required), "\u5141\u8BB8\u7A7A\u503C\uFF1A" + yes(field.nullable), "\u5355\u4F4D\uFF1A" + ((_b2 = field.unit) != null ? _b2 : "\u65E0\u5355\u4F4D"), "\u5B57\u6BB5\u8BF4\u660E\uFF1A" + (field.description || "\u672A\u586B\u5199")];
  if (Object.hasOwn(field, "scale")) lines.push("\u5C0F\u6570\u7CBE\u5EA6\uFF1A" + (field.scale === null ? "\u672A\u6307\u5B9A" : field.scale + " \u4F4D"));
  if (field.enum_values) lines.push("\u679A\u4E3E\u9009\u9879\uFF1A" + field.enum_values.map(literal).join("\u3001"));
  if (Object.hasOwn(field, "closed_enum")) lines.push("\u4EC5\u5141\u8BB8\u679A\u4E3E\u4E2D\u7684\u9009\u9879\uFF1A" + yes(field.closed_enum));
  if (field.text_format) lines.push("\u6574\u503C\u683C\u5F0F\uFF1A" + field.text_format.pattern, "\u6700\u591A\u5B57\u7B26\u6570\uFF1A" + field.text_format.max_codepoints);
  if (field.value_rule) {
    const rule = field.value_rule;
    lines.push("\u8BA1\u7B97\u65B9\u5F0F\uFF1A" + (rule.mode === "DEFAULT" ? "\u660E\u786E\u7F3A\u5931\u65F6\u6761\u4EF6\u9ED8\u8BA4" : "\u4ECE\u53EF\u9760\u5B57\u6BB5\u6D3E\u751F"), "\u6279\u51C6\u8BF4\u660E\uFF1A" + rule.reason);
    if (rule.mode === "DEFAULT") lines.push("\u5148\u590D\u5236\u6709\u503C\u7684\u539F\u5B57\u6BB5\uFF1A" + fieldName(rule.source_field_id, fields), "\u53EA\u6709\u539F\u5B57\u6BB5\u7F3A\u5931\u4E14\u539F\u6458\u5F55\u5B8C\u5168\u7B49\u4E8E\uFF1A" + literal(rule.missing_text), "\u5E76\u4E14\u539F\u5B57\u6BB5\u300C" + fieldName(rule.when.field_id, fields) + "\u300D\u7B49\u4E8E " + literal(rule.when.equals) + "\uFF0C\u624D\u5141\u8BB8\u9ED8\u8BA4");
    lines.push((rule.mode === "DEFAULT" ? "\u660E\u786E\u9ED8\u8BA4\u503C\uFF1A" : "\u6279\u51C6\u8868\u8FBE\u5F0F\uFF1A") + expression(rule.expression, fields));
  }
  return lines.join("\n");
}
function globalDefinition(schema) {
  var _a3;
  const rounding = { NONE: "\u4E0D\u5141\u8BB8\u820D\u5165", HALF_UP: "\u4E2D\u70B9\u8FDC\u79BB\u96F6", HALF_EVEN: "\u4E2D\u70B9\u53D6\u5076" };
  return ["\u6574\u7406\u7528\u9014\uFF1A" + schema.purpose, "\u4E00\u884C\u4EE3\u8868\uFF1A" + schema.row_kind, "\u8BC6\u522B\u8BB0\u5F55\u7684\u5B57\u6BB5\uFF1A" + (schema.identity_keys.length ? schema.identity_keys.map((id) => fieldName(id, schema.fields)).join("\u3001") : "\u672A\u8BBE\u7F6E"), "\u8BED\u8A00\uFF1A" + schema.locale, "\u65F6\u533A\uFF1A" + schema.timezone, "\u820D\u5165\u7B56\u7565\uFF1A" + ((_a3 = rounding[schema.rounding]) != null ? _a3 : schema.rounding), "\u5BFC\u51FA\u516C\u5F0F\u9632\u62A4\uFF1A" + yes(schema.export_policy.formula_protection), "CSV\u7F16\u7801\uFF1A" + schema.export_policy.csv_encoding, "CSV\u5206\u9694\u7B26\uFF1A" + literal(schema.export_policy.csv_separator), "\u8DE8\u5B57\u6BB5\u89C4\u5219\uFF1A" + (schema.rules.length ? "\n" + schema.rules.map((rule, i) => i + 1 + ". " + expression(rule, schema.fields)).join("\n") : "\u672A\u8BBE\u7F6E")].join("\n");
}
function appliedPrivateView(draft) {
  var _a3, _b2;
  const ref = draft == null ? void 0 : draft.private_template_reference;
  if (ref === null || ref === void 0) return null;
  if (!UUID8.test(ref.template_id) || !UUID8.test(ref.template_version_id) || !number(ref.version) || !HASH6.test(ref.content_sha256) || !draft.schema || digestText(canonical(draft.schema)) !== ref.content_sha256) throw new Error("\u5F53\u524D\u4EFB\u52A1\u7684\u5DF2\u5E94\u7528\u89C4\u8303\u5F15\u7528\u4E0E\u5FEB\u7167\u4E0D\u7B26\u3002");
  const schema = draft.schema;
  return { template_id: ref.template_id, template_version_id: ref.template_version_id, version: ref.version, name: (_a3 = ref.name_at_save) != null ? _a3 : "\u5DF2\u5E94\u7528\u7684\u79C1\u6709\u89C4\u8303", name_at_save: ref.name_at_save, content_sha256: ref.content_sha256, schema, title: ((_b2 = ref.name_at_save) != null ? _b2 : "\u5DF2\u5E94\u7528\u7684\u79C1\u6709\u89C4\u8303") + " \xB7 v" + ref.version, fieldDefinitions: schema.fields.map((field) => ({ id: field.field_id, label: field.label, definition: fieldDefinition(field, schema.fields) })), globalDefinition: globalDefinition(schema) };
}

// miniapp/src/private-schema-actions.js
var writable = () => state.session && ["READY_FOR_INPUT", "INPUT_RECEIVED", "WAITING_CONFIRMATION", "QUOTABLE"].includes(state.session.status);
var path = (id) => "/private-templates/" + id;
async function loadPrivateHistory(page, id, cursor) {
  var _a3;
  if (!cursor) page.setData({ templateHistory: null, historyRows: [], historyCursor: null, historyTemplateId: id, privateVersion: null, privateFieldOpen: "", privateGlobalsOpen: false, privateName: "" });
  const result = privateHistoryView(await businessTransport(path(id) + "/versions?limit=10" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "")), id);
  if (cursor && (page.data.historyTemplateId !== id || ((_a3 = page.data.templateHistory) == null ? void 0 : _a3.snapshot_version) !== result.snapshot_version)) throw new Error("\u5386\u53F2\u5FEB\u7167\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u7248\u672C\u5386\u53F2\u3002");
  const rows = cursor ? [...page.data.historyRows, ...result.versions] : result.versions;
  if (new Set(rows.map((v) => v.template_version_id)).size !== rows.length) throw new Error("\u7248\u672C\u5206\u9875\u5B58\u5728\u91CD\u590D\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6\u3002");
  page.setData({ templateHistory: result, historyRows: rows, historyCursor: result.next_cursor, historyTemplateId: id });
}
async function loadPrivateVersion(page, id, versionId) {
  page.setData({ privateVersion: null, privateFieldOpen: "", privateGlobalsOpen: false });
  const view = privateVersionView(await businessTransport(path(id) + "/versions/" + versionId), id, versionId);
  page.setData({ privateVersion: view, privateName: page.data.privateName || view.name });
  return view;
}
async function policy() {
  return api("/privacy/policies?environment=" + environment().provider + "_" + environment().os, "GET", null, null, true);
}
async function fresh(page, chosen) {
  const exact = await loadPrivateVersion(page, chosen.template_id, chosen.template_version_id);
  if (exact.content_sha256 !== chosen.content_sha256) throw new Error("\u6240\u9009\u7248\u672C\u6458\u8981\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
  return exact;
}
async function privateSchemaAction(action, id) {
  var _a3, _b2, _c, _d, _e, _f, _g;
  if (action === "template-history" || action === "use-template") {
    await loadPrivateHistory(this, id);
    return true;
  }
  if (action === "more-template-history") {
    if (this.data.historyCursor) await loadPrivateHistory(this, this.data.historyTemplateId, this.data.historyCursor);
    return true;
  }
  if (action === "read-template-version") {
    if (!this.data.historyRows.some((v) => v.template_version_id === id)) throw new Error("\u8BF7\u4ECE\u5F53\u524D\u5386\u53F2\u5FEB\u7167\u9009\u62E9\u7248\u672C\u3002");
    await loadPrivateVersion(this, this.data.historyTemplateId, id);
    return true;
  }
  if (action === "toggle-private-field") {
    this.setData({ privateFieldOpen: this.data.privateFieldOpen === id ? "" : id });
    return true;
  }
  if (action === "toggle-private-globals") {
    this.setData({ privateGlobalsOpen: !this.data.privateGlobalsOpen });
    return true;
  }
  if (action === "close-template-history") {
    this.setData({ templateHistory: null, historyRows: [], historyCursor: null, historyTemplateId: "", privateVersion: null, privateName: "" });
    return true;
  }
  if (action === "select-private-version") {
    const chosen = this.data.privateVersion;
    if (!chosen) throw new Error("\u8BF7\u5148\u6253\u5F00\u9700\u8981\u590D\u7528\u7684\u5386\u53F2\u7248\u672C\u5E76\u6838\u5BF9\u5B9A\u4E49\u3002");
    const exact = await fresh(this, chosen);
    if (!await confirm("\u9009\u62E9\u8FD9\u4E2A\u89C4\u8303\u7248\u672C", "\u9009\u62E9 v" + exact.version + "\uFF0C\u7A0D\u540E\u4ECD\u9700\u5728\u5DF2\u51C6\u5907\u597D\u7684\u672C\u6B21\u4F1A\u8BDD\u4E2D\u660E\u786E\u540C\u610F\u590D\u7528\u3002\u4E0D\u4F1A\u81EA\u52A8\u5206\u6790\u3001\u4ED8\u6B3E\u6216\u66FF\u6362\u4E3A\u6700\u65B0\u7248\u672C\u3002", "\u9009\u62E9\u6B64\u7248\u672C")) return true;
    state.selectedPrivateVersion = exact;
    state.privateApplied = null;
    state.draftMode = "PROVIDED";
    this.setData({ mode: (_b2 = (_a3 = state.task) == null ? void 0 : _a3.mode) != null ? _b2 : "PROVIDED" });
    await navigate("MP03");
    return true;
  }
  if (action === "prepare-private-session") {
    const chosen = state.selectedPrivateVersion, owner = state.accountId, oldId = (_c = state.session) == null ? void 0 : _c.session_id;
    if (!chosen) throw new Error("\u8BF7\u5148\u9009\u62E9\u79C1\u6709\u89C4\u8303\u7248\u672C\u3002");
    this.setData({ mode: "PROVIDED" });
    await this.act("new");
    if (state.accountId !== owner) throw new Error("\u8D26\u53F7\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u672C\u4EBA\u89C4\u8303\u3002");
    if (((_d = state.session) == null ? void 0 : _d.session_id) && state.session.session_id !== oldId) {
      state.selectedPrivateVersion = chosen;
      state.draftMode = "PROVIDED";
      this.setData({ mode: "PROVIDED", privateVersion: chosen, privateApplied: false, notice: "\u65B0\u4F1A\u8BDD\u6B63\u5728\u5B8C\u6574\u51C6\u5907\uFF1B\u5C1A\u672A\u63D0\u4EA4\u6240\u9009\u89C4\u8303\u6216\u4EFB\u4F55\u8D44\u6599\u3002" });
      await this.refresh();
    }
    return true;
  }
  if (action === "clear-private-selection") {
    if (state.privateApplied && state.privateApplied.task_id === ((_e = state.task) == null ? void 0 : _e.task_id)) throw new Error("\u8FD9\u4E2A\u7248\u672C\u5DF2\u6210\u4E3A\u5F53\u524D\u89C4\u8303\u8F93\u5165\uFF1B\u9700\u8981\u4FEE\u6539\u8BF7\u91CD\u65B0\u9009\u62E9\u5E76\u660E\u786E\u5E94\u7528\u3002");
    state.selectedPrivateVersion = null;
    state.privateApplied = null;
    this.setData({ privateVersion: null, privateApplied: false, fields: [] });
    await this.refresh();
    return true;
  }
  if (action === "copy-private-version") {
    const chosen = this.data.privateVersion, name = this.data.privateName.trim();
    if (!chosen || !name) throw new Error("\u8BF7\u6253\u5F00\u7248\u672C\u5E76\u586B\u5199\u72EC\u7ACB\u526F\u672C\u540D\u79F0\u3002");
    const exact = await fresh(this, chosen);
    if (!await confirm("\u590D\u5236\u4E3A\u72EC\u7ACB\u79C1\u6709\u89C4\u8303", "\u53EA\u590D\u5236 v" + exact.version + " \u7684\u5B8C\u6574\u5B57\u6BB5\u548C\u89C4\u5219\uFF0C\u4E0D\u590D\u5236\u8BB0\u5F55\u3001\u8BC1\u636E\u3001\u6765\u6E90\u6216\u4EFB\u52A1\u6743\u76CA\u3002\u526F\u672C\u4EE5\u540E\u72EC\u7ACB\u7F16\u8F91\uFF1B\u8BF7\u786E\u8BA4\u540D\u79F0\u548C\u89C4\u5219\u6CA1\u6709\u5177\u4F53\u4E2A\u4EBA\u8D44\u6599\u3002", "\u660E\u786E\u4FDD\u5B58\u526F\u672C")) return true;
    const current = await policy(), consent = await this.write("private-copy-consent", "/privacy/consents", { policy_version: current.policy_version, scopes: ["SAVE_PRIVATE_TEMPLATE"], action: "GRANT" });
    const result = await businessTransport(path(exact.template_id) + "/copies", "POST", { source_version_id: exact.template_version_id, expected_source_sha256: exact.content_sha256, name, policy_consent_id: consent.consent_id, confirm: true }, this.key("private-copy"));
    if (!/^[a-f0-9-]{36}$/i.test((_f = result == null ? void 0 : result.template_id) != null ? _f : "") || !/^[a-f0-9-]{36}$/i.test((_g = result.template_version_id) != null ? _g : "") || result.template_id === exact.template_id) throw new Error("\u526F\u672C\u56DE\u6267\u4E0D\u53EF\u6838\u5BF9\uFF0C\u8BF7\u67E5\u8BE2\u539F\u52A8\u4F5C\u3002");
    this.done("private-copy");
    this.setData({ notice: "\u5DF2\u4FDD\u5B58\u72EC\u7ACB\u526F\u672C\uFF1B\u539F\u89C4\u8303\u548C\u5DF2\u91C7\u7528\u4EFB\u52A1\u6CA1\u6709\u53D8\u5316\u3002" });
    await this.refresh();
    await loadPrivateHistory(this, result.template_id);
    return true;
  }
  if (action === "apply-private-version") {
    const chosen = state.selectedPrivateVersion;
    if (!chosen) throw new Error("\u8BF7\u5148\u9009\u62E9\u9700\u8981\u590D\u7528\u7684\u7CBE\u786E\u7248\u672C\u3002");
    if (!writable()) throw new Error("\u8BF7\u5148\u65B0\u5EFA\u4F1A\u8BDD\u5E76\u7B49\u5F85\u5B8C\u6574\u51C6\u5907\u5B8C\u6210\u3002");
    if (!state.consent) throw new Error("\u8BF7\u5148\u5728\u9690\u79C1\u4E0E\u6570\u636E\u786E\u8BA4\u672C\u6B21\u8D44\u6599\u5904\u7406\u7528\u9014\u3002");
    const exact = await fresh(this, chosen);
    if (!await confirm("\u672C\u6B21\u590D\u7528\u79C1\u6709\u89C4\u8303 v" + exact.version, "\u53EA\u6388\u6743\u5C06\u8FD9\u4E2A\u7CBE\u786E\u7248\u672C\u7528\u4E8E\u672C\u6B21\u4EFB\u52A1\u7684\u5B8C\u6574\u5206\u6790\uFF1B\u4E0D\u8868\u793A\u89C4\u5219\u5DF2\u9002\u5408\u65B0\u8D44\u6599\u3002\u4E4B\u540E\u4ECD\u9700\u5BA1\u9605\u5206\u6790\u548C\u91C7\u7528\u89C4\u8303\u3001\u786E\u8BA4\u8D39\u7528\u3002\u672C\u6B21\u590D\u7528\u540C\u610F15\u5206\u949F\u5185\u6709\u6548\uFF0C\u53EF\u5728\u9690\u79C1\u4E0E\u6570\u636E\u64A4\u56DE\u672A\u6765\u590D\u7528\u3002", "\u540C\u610F\u672C\u6B21\u590D\u7528")) return true;
    const task = await this.ensureTask(), current = await policy(), consent = await this.write("private-reuse-consent", "/privacy/consents", { policy_version: current.policy_version, scopes: ["REUSE_PRIVATE_TEMPLATE"], action: "GRANT" });
    await this.write("private-reuse", "/tasks/" + task.task_id + "/standard", { private_template_version_id: exact.template_version_id, private_template_sha256: exact.content_sha256, reuse_consent_id: consent.consent_id, expected_task_version: task.version });
    state.selectedPrivateVersion = exact;
    state.quote = null;
    state.confirmation = null;
    state.proposal = null;
    state.plan = null;
    state.privateApplied = { task_id: task.task_id, version_id: exact.template_version_id };
    remember();
    await refreshTask();
    await this.refresh();
    this.setData({ notice: "\u5DF2\u5C06\u6240\u9009\u7248\u672C\u7528\u4E8E\u5F53\u524D\u89C4\u8303\u8F93\u5165\u3002\u8BF7\u6DFB\u52A0\u5B9E\u9645\u8D44\u6599\u5E76\u5B8C\u6574\u5206\u6790\uFF0C\u518D\u5BA1\u9605\u786E\u8BA4\u3002" });
    return true;
  }
  if (action === "delete-private-template") {
    const template = this.data.templates.find((t) => t.template_id === id);
    if (!template) throw new Error("\u8BF7\u4ECE\u672C\u4EBA\u5F53\u524D\u89C4\u8303\u5217\u8868\u9009\u62E9\u5220\u9664\u5BF9\u8C61\u3002");
    if (!await confirm("\u5220\u9664\u79C1\u6709\u89C4\u8303\u7684\u5168\u90E8\u5386\u53F2\u5185\u5BB9", "\u7ACB\u5373\u505C\u6B62\u8BE5\u89C4\u8303\u7684\u672A\u6765\u590D\u7528\uFF0C\u6E05\u9664\u5B83\u4FDD\u5B58\u7684\u6240\u6709\u7248\u672C\u6B63\u6587\u4E0E\u540D\u79F0\u3002\u72EC\u7ACB\u590D\u5236\u7684\u89C4\u8303\u548C\u5DF2\u7ECF\u91C7\u7528\u7684\u4EFB\u52A1\u5FEB\u7167\u7EE7\u7EED\u4FDD\u7559\uFF1B\u5B83\u4EEC\u9700\u8981\u5206\u522B\u9009\u62E9\u5220\u9664\u3002", "\u660E\u786E\u5220\u9664\u89C4\u8303\u5185\u5BB9")) return true;
    const result = await this.write("private-delete-" + id, "/data-deletion-requests", { resource_scope: { kind: "PRIVATE_TEMPLATE", resource_ids: [id] }, confirmation: true });
    rememberDeletion(result);
    this.setData({ templateHistory: null, historyRows: [], historyCursor: null, privateVersion: null, historyTemplateId: "", privateName: "", notice: "\u6240\u9009\u89C4\u8303\u5DF2\u505C\u6B62\u8BBF\u95EE\uFF0C\u6B63\u5728\u6E05\u7406\u5168\u90E8\u5386\u53F2\u5185\u5BB9\uFF1B\u53EF\u5728\u9690\u79C1\u4E0E\u6570\u636E\u67E5\u8BE2\u8FDB\u5EA6\u3002" });
    await this.refresh();
    return true;
  }
  if (action === "withdraw-private-reuse") {
    if (!await confirm("\u64A4\u56DE\u4EE5\u540E\u590D\u7528\u79C1\u6709\u89C4\u8303", "\u505C\u6B62\u5DF2\u6709\u590D\u7528\u540C\u610F\u7528\u4E8E\u65B0\u7684\u590D\u7528\u8BF7\u6C42\uFF1B\u5DF2\u7ECF\u91C7\u7528\u7684\u4EFB\u52A1\u5FEB\u7167\u548C\u5DF2\u4FDD\u5B58\u89C4\u8303\u7EE7\u7EED\u4FDD\u7559\u3002\u9700\u8981\u5220\u9664\u5185\u5BB9\u65F6\u8BF7\u4F7F\u7528\u4E3B\u52A8\u9690\u79C1\u5220\u9664\u3002", "\u64A4\u56DE\u590D\u7528\u540C\u610F")) return true;
    const current = await policy();
    await this.write("private-reuse-withdraw", "/privacy/consents", { policy_version: current.policy_version, scopes: ["REUSE_PRIVATE_TEMPLATE"], action: "WITHDRAW" });
    this.setData({ notice: "\u5DF2\u64A4\u56DE\u4EE5\u540E\u590D\u7528\u79C1\u6709\u89C4\u8303\u7684\u540C\u610F\uFF1B\u5386\u53F2\u5FEB\u7167\u4FDD\u7559\u3002" });
    return true;
  }
  return false;
}

// miniapp/src/refund-summary-view.js
var labels = { NONE: "\u65E0\u9000\u6B3E\u7533\u8BF7", UNKNOWN: "\u9000\u6B3E\u4ECD\u6709\u5F85\u6838\u5BF9\u8BF7\u6C42", PROCESSING: "\u4ECD\u6709\u9000\u6B3E\u5904\u7406\u4E2D", REQUESTED: "\u4ECD\u6709\u9000\u6B3E\u5DF2\u7533\u8BF7", FAILED: "\u6709\u9000\u6B3E\u8BF7\u6C42\u672A\u6210\u529F", SUCCEEDED: "\u672C\u6B21\u7533\u8BF7\u5DF2\u9000\u56DE" };
var countKeys = ["requested", "processing", "unknown", "succeeded", "failed"];
var integer = (v) => Number.isSafeInteger(v) && v >= 0;
function refundSummaryView(order) {
  var _a3, _b2, _c, _d;
  const s = order == null ? void 0 : order.refund_summary, fallback = { available: false, valid: false, title: (_a3 = labels[order == null ? void 0 : order.refund_status]) != null ? _a3 : "\u9000\u6B3E\u72B6\u6001\u5F85\u6838\u5BF9", message: "\u5C1A\u65E0\u53EF\u6838\u5BF9\u7684\u9010\u7B14\u9000\u6B3E\u6458\u8981\uFF0C\u8BF7\u67E5\u8BE2\u539F\u8BA2\u5355\uFF1B\u672A\u77E5\u4E0D\u4EE3\u8868\u5DF2\u9000\u56DE\u3002", canRefund: false };
  if (!s) return fallback;
  const c = s.request_counts;
  if (s.protocol !== "P07-ORDER-REFUND-SUMMARY-1" || !Object.hasOwn(labels, s.status) || s.status !== order.refund_status || !c || !integer(c.total) || countKeys.some((k) => !integer(c[k])) || countKeys.reduce((n, k) => n + c[k], 0) !== c.total || !["CNY_FEN", "DOUYIN_DIAMOND"].includes(s.amount_unit) || s.amount_unit !== ((_b2 = order.amount) == null ? void 0 : _b2.amount_unit) || s.refunded_minor !== order.refunded_minor || !integer(s.refunded_minor) || !integer(s.reserved_minor) || [s.successful_request_minor, s.pending_request_minor, s.available_minor].some((v) => v !== null && !integer(v)) || typeof s.consistent !== "boolean" || typeof s.reconciliation_required !== "boolean" || !["NONE", "PARTIAL", "FULL", "UNVERIFIED"].includes(s.amount_progress)) return __spreadProps(__spreadValues({}, fallback), { title: "\u9000\u6B3E\u6458\u8981\u9700\u8981\u91CD\u65B0\u6838\u5BF9" });
  const blocked = !s.consistent || s.reconciliation_required, paid = order.payment_status === "CONFIRMED";
  const status = blocked || c.unknown ? "UNKNOWN" : c.processing ? "PROCESSING" : c.requested ? "REQUESTED" : c.failed ? "FAILED" : c.succeeded ? "SUCCEEDED" : "NONE";
  if (s.status !== status) return fallback;
  if (blocked && (s.status !== "UNKNOWN" || s.available_minor !== null || s.amount_progress !== "UNVERIFIED")) return fallback;
  if (!blocked && (!integer((_c = order.amount) == null ? void 0 : _c.amount_minor) || s.successful_request_minor !== s.refunded_minor || s.pending_request_minor !== s.reserved_minor || s.available_minor !== (paid ? order.amount.amount_minor - s.refunded_minor - s.reserved_minor : null) || s.amount_progress !== (!paid ? "UNVERIFIED" : s.refunded_minor === 0 ? "NONE" : s.refunded_minor === order.amount.amount_minor ? "FULL" : "PARTIAL"))) return fallback;
  const title = blocked ? "\u9000\u6B3E\u8BB0\u5F55\u9700\u8981\u6838\u5BF9" : !paid ? "\u4ED8\u6B3E\u5C1A\u672A\u6838\u5B9E\uFF0C\u9000\u6B3E\u4F59\u989D\u5F85\u6838\u5BF9" : s.amount_progress === "FULL" && s.status === "SUCCEEDED" ? "\u539F\u8BA2\u5355\u5DF2\u5168\u989D\u9000\u56DE" : s.status === "SUCCEEDED" && s.amount_progress === "PARTIAL" ? "\u5DF2\u90E8\u5206\u9000\u56DE\uFF0C\u975E\u6574\u5355\u9000\u6B3E" : labels[s.status];
  return { available: true, valid: true, title, message: blocked ? "\u8BB0\u5F55\u3001\u8D26\u672C\u6216\u5360\u989D\u5B58\u5728\u5F85\u6838\u5BF9\u9879\uFF0C\u8BF7\u67E5\u8BE2\u539F\u8BA2\u5355\u6216\u8054\u7CFB\u552E\u540E\u3002\u4E0D\u4F1A\u6309\u672A\u77E5\u7ED3\u679C\u81EA\u52A8\u589E\u52A0\u9000\u6B3E\u3002" : !paid ? "\u62A5\u4EF7\u91D1\u989D\u4E0D\u4EE3\u8868\u5DF2\u4ED8\u6B3E\uFF0C\u53EF\u9000\u4F59\u989D\u8981\u5148\u6838\u5BF9\u539F\u5E73\u53F0\u5B9E\u4ED8\u3002" : s.amount_progress === "FULL" ? "\u5DF2\u6838\u5B9E\u9000\u56DE\u91D1\u989D\u8FBE\u5230\u539F\u8BA2\u5355\u91D1\u989D\u3002" : s.amount_progress === "PARTIAL" ? "\u5DF2\u9000\u91D1\u989D\u4E0D\u4EE3\u8868\u6574\u5355\u9000\u5B8C\uFF1B\u5176\u4F59\u8BF7\u6C42\u548C\u53EF\u9000\u4F59\u989D\u5206\u522B\u5217\u793A\u3002" : "\u7533\u8BF7\u6216\u5904\u7406\u4E2D\u4E0D\u8868\u793A\u5DF2\u5230\u8D26\uFF0C\u91D1\u989D\u59CB\u7EC8\u6309\u539F\u8BA2\u5355\u5355\u4F4D\u6838\u5BF9\u3002", unit: s.amount_unit === "CNY_FEN" ? "\u4EBA\u6C11\u5E01\u5206" : "\u6296\u97F3\u94BB\u77F3", refunded: s.refunded_minor, reserved: s.reserved_minor, availableAmount: !paid ? "\u5F85\u5B9E\u4ED8\u6838\u5BF9" : s.available_minor === null ? "\u5F85\u6838\u5BF9" : String(s.available_minor), counts: c, progress: s.amount_progress, canRefund: paid && !blocked && s.available_minor > 0 && ((_d = order.allowed_actions) == null ? void 0 : _d.some((a) => a.action === "REFUND" && a.enabled === true)) === true };
}

// miniapp/src/order-recovery-view.js
var states2 = { ACTIVE: ["\u539F\u62A5\u4EF7\u4ECD\u6709\u6548", "\u8BF7\u6309\u539F\u786E\u8BA4\u8303\u56F4\u6838\u5BF9\u8D39\u7528\uFF0C\u662F\u5426\u4ED8\u6B3E\u4EE5\u539F\u5E73\u53F0\u670D\u52A1\u7AEF\u4E8B\u5B9E\u4E3A\u51C6\u3002"], QUERY_ORIGINAL: ["\u62A5\u4EF7\u5DF2\u8FC7\u671F\uFF0C\u5148\u6838\u5BF9\u539F\u8BA2\u5355", "\u72B6\u6001\u672A\u77E5\u3001\u4ED8\u6B3E\u5904\u7406\u4E2D\u3001\u5931\u8D25\u6216\u666E\u901A\u4EA4\u6613\u5173\u95ED\u90FD\u4E0D\u80FD\u5F53\u4F5C\u786E\u5B9A\u672A\u4ED8\u3002\u4E0D\u8981\u91CD\u590D\u4ED8\u6B3E\uFF1B\u8BF7\u7EE7\u7EED\u67E5\u8BE2\u6B64\u539F\u8BA2\u5355\u6216\u8054\u7CFB\u552E\u540E\u3002"], RECONFIRM_AVAILABLE: ["\u53EF\u660E\u786E\u505C\u6B62\u65E7\u5355\u6536\u94F6\u5E76\u91CD\u65B0\u786E\u8BA4", "\u670D\u52A1\u7AEF\u5DF2\u6838\u5BF9\u539F\u5355\u4ECE\u672A\u63D0\u4EA4\uFF0C\u6216\u53D6\u5F97\u8FD1\u671F\u660E\u786E\u672A\u4ED8\u5173\u5355\u8BC1\u660E\u3002\u7EE7\u7EED\u540E\u4F1A\u6C38\u4E45\u505C\u6B62\u65E7\u5355\u7684\u65B0\u6536\u94F6\uFF0C\u91CD\u65B0\u5206\u6790\u3001\u5BA1\u9605\u5DEE\u5F02\u3001\u91C7\u7528\u89C4\u8303\u548C\u786E\u8BA4\u65B0\u8D39\u7528\uFF1B\u4E0D\u4F1A\u81EA\u52A8\u6263\u6B3E\u3002"], RUNTIME_CLOSED: ["\u539F\u4EFB\u52A1\u73AF\u5883\u5DF2\u505C\u6B62\u6216\u5230\u671F", "\u4E0D\u4F1A\u590D\u6D3B\u5DF2\u6E05\u7406\u7684\u4EFB\u52A1\u3002\u7EE7\u7EED\u6838\u5BF9\u539F\u4ED8\u6B3E\u4E0E\u9000\u6B3E\uFF1B\u786E\u9700\u91CD\u65B0\u6574\u7406\u65F6\u8BF7\u660E\u786E\u65B0\u5EFA\u4F1A\u8BDD\u5E76\u91CD\u65B0\u63D0\u4EA4\u8D44\u6599\u3002"], RETIRED: ["\u539F\u5355\u5DF2\u505C\u6B62\u65B0\u6536\u94F6", "\u539F\u8BA2\u5355\u7EE7\u7EED\u4FDD\u7559\u67E5\u8BE2\u548C\u552E\u540E\uFF0C\u4E0D\u80FD\u91CD\u65B0\u6253\u5F00\u65E7\u6536\u94F6\u3002\u4E4B\u540E\u82E5\u6838\u5B9E\u665A\u5230\u4ED8\u6B3E\uFF0C\u5C06\u6309\u539F\u5355\u4E8B\u5B9E\u5904\u7406\uFF0C\u4E0D\u80FD\u7528\u4E8E\u65B0\u5408\u540C\u3002"], PAID_OR_REFUND: ["\u6309\u539F\u5B9E\u4ED8\u4E0E\u9000\u6B3E\u4E8B\u5B9E\u5904\u7406", "\u672C\u5730\u62A5\u4EF7\u5230\u671F\u4E0D\u62B9\u9664\u4ED8\u6B3E\u3002\u662F\u5426\u4ECD\u53EF\u751F\u4EA7\u7531\u670D\u52A1\u7AEF\u5F53\u524D\u6743\u76CA\u51B3\u5B9A\uFF1B\u65E7\u73AF\u5883\u4E0D\u80FD\u7EE7\u7EED\u65F6\u6838\u5BF9\u539F\u8DEF\u9000\u6B3E\uFF0C\u672A\u77E5\u4E0D\u4EE3\u8868\u5DF2\u9000\u6B3E\u3002"], UNAVAILABLE: ["\u5F53\u524D\u8303\u56F4\u4E0D\u652F\u6301\u539F\u5355\u6062\u590D", "\u786E\u8BA4\u8303\u56F4\u6216\u751F\u4EA7\u72B6\u6001\u5DF2\u6539\u53D8\u3002\u8BF7\u67E5\u8BE2\u539F\u8BA2\u5355\u4E0E\u552E\u540E\uFF0C\u4E0D\u8981\u91CD\u5F00\u65E7\u6536\u94F6\u6216\u81EA\u884C\u91CD\u590D\u4ED8\u6B3E\u3002"] };
function originalOrderRecovery(value, orderId) {
  var _a3;
  if (!value || value.protocol !== "P07-ORDER-RECOVERY-1" || value.order_id !== orderId || !Object.prototype.hasOwnProperty.call(states2, value.status) || value.unknown_is_unpaid !== false || value.remote_close_supported !== false || typeof value.can_reconfirm !== "boolean" || [value.order_version, value.task_version, value.session_version].some((v) => !Number.isSafeInteger(v) || v < 1) || !Number.isFinite(Date.parse(value.quote_expires_at)) || value.idle_expires_at !== null && !Number.isFinite(Date.parse(value.idle_expires_at))) throw new Error("\u539F\u5355\u6062\u590D\u51ED\u636E\u4E0D\u53EF\u6838\u5BF9\uFF0C\u5DF2\u505C\u6B62\u65B0\u64CD\u4F5C\u3002");
  const allowed = value.status === "RECONFIRM_AVAILABLE" && ["NEVER_SUBMITTED", "VERIFIED_CLOSED"].includes(value.reason_code);
  if (value.can_reconfirm !== allowed) throw new Error("\u539F\u5355\u6062\u590D\u8BB8\u53EF\u4E0D\u4E00\u81F4\uFF0C\u5DF2\u505C\u6B62\u65B0\u64CD\u4F5C\u3002");
  return __spreadProps(__spreadValues({}, value), { title: states2[value.status][0], message: states2[value.status][1], canReconfirm: allowed, quoteExpiry: value.quote_expires_at, idleExpiry: (_a3 = value.idle_expires_at) != null ? _a3 : "\u672A\u63D0\u4F9B" });
}

// miniapp/src/schema-change-view.js
var labels2 = { label: "\u5B57\u6BB5\u540D\u79F0", description: "\u5B57\u6BB5\u542B\u4E49", order: "\u5B57\u6BB5\u987A\u5E8F", type: "\u6570\u636E\u7C7B\u578B", required: "\u5FC5\u586B", nullable: "\u5141\u8BB8\u7A7A\u503C", unit: "\u5355\u4F4D", scale: "\u5C0F\u6570\u7CBE\u5EA6", enum_values: "\u679A\u4E3E\u9009\u9879", closed_enum: "\u5C01\u95ED\u679A\u4E3E", text_format: "\u6587\u672C\u683C\u5F0F", value_rule: "\u6D3E\u751F\uFF0F\u9ED8\u8BA4\u89C4\u5219", purpose: "\u89C4\u8303\u7528\u9014", row_kind: "\u4E00\u884C\u4EE3\u8868\u7684\u5BF9\u8C61", identity_keys: "\u8BC6\u522B\u8BB0\u5F55\u7684\u5B57\u6BB5", locale: "\u8BED\u8A00", timezone: "\u65F6\u533A", rounding: "\u820D\u5165\u7B56\u7565", rules: "\u8DE8\u5B57\u6BB5\u89C4\u5219", export_policy: "\u5BFC\u51FA\u7B56\u7565", schema_id: "\u89C4\u8303\u6807\u8BC6", version: "\u89C4\u8303\u7248\u672C", origin: "\u89C4\u8303\u6765\u6E90", field_sequence: "\u5B57\u6BB5\u5217\u8868\u987A\u5E8F", "$presence": "\u5B57\u6BB5\u5B58\u5728\u6027" };
function changeView(proposal) {
  var _a3, _b2, _c;
  const change = (_a3 = proposal == null ? void 0 : proposal.change_preview) == null ? void 0 : _a3.schema_change;
  if (!change) return null;
  return {
    sha256: change.sha256,
    baseVersion: change.base_proposal_version,
    beforeGoal: (_b2 = change.before_goal) != null ? _b2 : "\u672A\u8BBE\u7F6E",
    afterGoal: (_c = change.after_goal) != null ? _c : "\u672A\u8BBE\u7F6E",
    goalChanged: change.before_goal !== change.after_goal,
    beforeGoalVersion: change.before_goal_version,
    afterGoalVersion: change.after_goal_version,
    beforePreview: change.before_preview_count,
    afterPreview: change.after_preview_count,
    beforeEstimate: change.before_estimated_records === null ? "\u672A\u77E5" : String(change.before_estimated_records),
    afterEstimate: change.after_estimated_records === null ? "\u672A\u77E5" : String(change.after_estimated_records),
    fields: change.field_changes.map((c) => {
      var _a4, _b3, _c2, _d;
      return { id: c.field_id, label: (_d = (_c2 = (_a4 = c.after) == null ? void 0 : _a4.label) != null ? _c2 : (_b3 = c.before) == null ? void 0 : _b3.label) != null ? _d : c.field_id, kind: { ADDED: "\u65B0\u589E\u5B57\u6BB5", REMOVED: "\u5220\u9664\u5B57\u6BB5", UPDATED: "\u4FEE\u6539\u5B57\u6BB5" }[c.kind], properties: c.properties.map((p) => {
        var _a5;
        return (_a5 = labels2[p]) != null ? _a5 : p;
      }).join("\u3001"), before: JSON.stringify(c.before, null, 2), after: JSON.stringify(c.after, null, 2) };
    }),
    globals: change.global_changes.map((c) => {
      var _a4;
      return { id: c.property, label: (_a4 = labels2[c.property]) != null ? _a4 : c.property, before: c.before_json, after: c.after_json };
    }),
    impacts: change.sample_impacts.map((r, i) => ({ id: r.record_id, title: "\u539F\u5206\u6790\u6837\u672C " + (i + 1), changed: r.changed_field_ids.join("\u3001") || "\u672A\u53D1\u73B0\u5B9A\u4E49\u6539\u52A8", removed: r.removed_non_null_field_ids.join("\u3001") || "\u65E0\u5DF2\u77E5\u975E\u7A7A\u5B57\u6BB5\u5220\u9664", invalid: r.invalid_under_new_schema.join("\u3001") || "\u672A\u53D1\u73B0\u57FA\u7840\u7C7B\u578B\uFF0F\u683C\u5F0F\u5931\u8D25" })),
    warning: "\u53EA\u68C0\u67E5\u539F\u5206\u6790\u6837\u672C\uFF0C\u4E0D\u4EE3\u8868\u5168\u91CF\u5F71\u54CD\u3002\u65B0\u65E7\u6837\u672C\u672A\u5EFA\u7ACB\u8EAB\u4EFD\u5BF9\u5E94\uFF1B\u7C92\u5EA6\uFF0F\u5408\u5E76\u62C6\u5206\u548C\u91CD\u8981\u6027\u4ECD\u9700\u6838\u5BF9\u3002\u9884\u8BA1\u6761\u6570\u4E0D\u662F\u5DF2\u9A8C\u8BC1\u8BB0\u5F55\u6570\u3002"
  };
}

// miniapp/src/presentation.js
var types2 = { TEXT: "\u6587\u672C", INTEGER: "\u6574\u6570", DECIMAL: "\u91D1\u989D / \u6570\u503C", DATE: "\u65E5\u671F", DATETIME: "\u65E5\u671F\u65F6\u95F4", BOOLEAN: "\u662F / \u5426", ENUM: "\u9009\u9879" };
function fileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "\u5927\u5C0F\u5F85\u6838\u5BF9";
  return bytes < 1e3 ? bytes + " B" : bytes < 1e6 ? (bytes / 1e3).toFixed(bytes < 1e4 ? 1 : 0) + " KB" : (bytes / 1e6).toFixed(1) + " MB";
}
function sourceView(source) {
  const name = source.name || "\u6587\u5B57\u8D44\u6599", icon = /\.pdf$/i.test(name) ? "pdf" : /\.(png|jpe?g|webp)$/i.test(name) ? "image" : /\.(xlsx?|csv)$/i.test(name) ? "sheet" : "document";
  return __spreadProps(__spreadValues({}, source), { icon, meta: fileSize(source.bytes) + " \xB7 " + (source.status === "PURGED" ? "\u539F\u4EF6\u5DF2\u6E05\u7406" : "\u5DF2\u63A5\u6536") });
}
function fieldView(field) {
  return __spreadProps(__spreadValues({}, field), {
    icon: ["DATE", "DATETIME"].includes(field.type) ? "calendar" : ["INTEGER", "DECIMAL"].includes(field.type) ? "currency" : "text",
    meta: (types2[field.type] || field.type) + " \xB7 " + (field.required ? "\u5FC5\u586B" : "\u9009\u586B"),
    reason: field.description || "\u6309\u5F53\u524D\u89C4\u8303\u6574\u7406"
  });
}
function fieldExamples(fields) {
  const selected = [], seen = /* @__PURE__ */ new Set();
  for (const field of fields) {
    if (!seen.has(field.type)) {
      selected.push(field);
      seen.add(field.type);
    }
    if (selected.length === 3) break;
  }
  for (const field of fields) {
    if (selected.length === 3) break;
    if (!selected.includes(field)) selected.push(field);
  }
  return selected.map(fieldView);
}
function tableView(records, schema) {
  const fields = ((schema == null ? void 0 : schema.fields) || []).slice(0, 4);
  return {
    previewColumns: fields.map((f) => ({ id: f.field_id, label: f.label })),
    previewRows: records.slice(0, 5).map((r) => ({ id: r.record_id, cells: fields.map((f) => {
      const cell = r.fields.find((v) => v.field_id === f.field_id);
      return { id: f.field_id, value: (cell == null ? void 0 : cell.typed_value) == null ? "\u5F85\u8865" : String(cell.typed_value), unresolved: (cell == null ? void 0 : cell.typed_value) == null };
    }) }))
  };
}
function issueView(issue, record, schema) {
  const field = schema == null ? void 0 : schema.fields.find((f) => f.field_id === issue.field_id), cells = (record == null ? void 0 : record.fields) || [];
  const label = (f) => {
    var _a3;
    return ((_a3 = schema == null ? void 0 : schema.fields.find((x) => x.field_id === f.field_id)) == null ? void 0 : _a3.label) || f.field_id;
  };
  const identified = cells.filter((f) => {
    var _a3;
    return f.typed_value != null && ((_a3 = schema == null ? void 0 : schema.identity_keys) == null ? void 0 : _a3.includes(f.field_id));
  });
  const other = cells.filter((f) => {
    var _a3;
    return f.typed_value != null && !((_a3 = schema == null ? void 0 : schema.identity_keys) == null ? void 0 : _a3.includes(f.field_id)) && f.field_id !== issue.field_id;
  }).sort((a, b) => {
    var _a3, _b2;
    return Number(((_a3 = schema == null ? void 0 : schema.fields.find((f) => f.field_id === b.field_id)) == null ? void 0 : _a3.type) === "INTEGER") - Number(((_b2 = schema == null ? void 0 : schema.fields.find((f) => f.field_id === a.field_id)) == null ? void 0 : _b2.type) === "INTEGER");
  });
  const issueCell = cells.find((f) => f.field_id === issue.field_id);
  const facts = [issueCell || { field_id: issue.field_id, typed_value: null }, ...other].slice(0, 3).map((f) => {
    var _a3;
    return { id: f.field_id, label: label(f), value: f.typed_value == null ? "\u5F85\u8865" : String(f.typed_value) + (((_a3 = schema == null ? void 0 : schema.fields.find((x) => x.field_id === f.field_id)) == null ? void 0 : _a3.unit) ? " " + schema.fields.find((x) => x.field_id === f.field_id).unit : ""), unresolved: f.field_id === issue.field_id };
  });
  return {
    issueLabel: (field == null ? void 0 : field.label) || issue.field_id,
    issueRecordTitle: identified[0] ? String(identified[0].typed_value) : "\u8BB0\u5F55 " + (record ? record.ordinal + 1 : issue.record_id),
    issueRecordSubtitle: identified.slice(1).map((f) => String(f.typed_value)).join(" \xB7 ") || (schema == null ? void 0 : schema.row_kind) || "\u5F85\u786E\u8BA4\u7684\u539F\u8BB0\u5F55",
    issueFacts: facts,
    issueRecordAvailable: !!record
  };
}

// assets/brand/current.json
var current_default = {
  protocol: "P07-BRAND-IDENTITY-1",
  release_id: "P07-BRAND-CIYUANSHIXU-1.0.0",
  version: "1.0.0",
  approved_at: "2026-11-01",
  status: "USER_APPROVED",
  name_zh: "\u8BCD\u5143\u62FE\u5E8F",
  project_alias_en: "Table Purifier",
  previous_name_zh: "\u8868\u683C\u4FEE\u590D\u7AD9",
  tagline_zh: "\u628A\u96F6\u6563\u8D44\u6599\uFF0C\u6574\u7406\u6210\u6709\u636E\u53EF\u67E5\u7684\u8868\u683C",
  short_description_zh: "AI \u8D44\u6599\u6574\u7406\u4E0E\u89C4\u8303\u6210\u8868\u5DE5\u5177",
  selection: {
    authority: "USER_MESSAGE",
    instruction: "\u5B9A\u7A3F\u4E3A \u8BCD\u5143\u62FE\u5E8F\uFF1BLOGO\u4F7F\u752806",
    concept_id: "06",
    slug: "06-folded-paper",
    name_zh: "\u6298\u7EB8\u5F52\u6863",
    name_en: "Folded Paper",
    source: "assets/brand/logo-exploration/2026-11-01/originals/06-folded-paper.png",
    source_sha256: "bb4f0cc9e23200d060753468f75fe8676e7656f0aa4d93d5fd16a86220f2b830"
  },
  asset_directory: "assets/brand/ciyuan-shixu/v1.0.0",
  palette: {
    logo_jade: "#167864",
    logo_orange: "#EB9B4A",
    logo_paper: "#FADEB7",
    text: "#203C32",
    background: "#EAF1EE",
    surface: "#FFFFFF",
    ui_primary: "#17745E"
  },
  rules: {
    clear_space: "At least 1/8 of the visible mark height on each side; supplied icon canvases use 78% visible height.",
    minimum_color_mark_px: 32,
    preferred_color_mark_px: 64,
    small_16_24_px: "Favicon-only silhouette; internal detail is not guaranteed readable.",
    vector_master: "NOT_CREATED",
    english_brand_name: "NOT_SEPARATELY_APPROVED",
    frozen_b_design: "PRESERVED_UNCHANGED",
    ui_theme: "B1.0.0 with the approved brand name/logo overlay"
  },
  scope: {
    local_source_branding: true,
    repository_and_workspace_renamed: false,
    application_deployment: false,
    new_image_generation: false,
    live_platform_acceptance: "NOT_RUN"
  }
};

// miniapp/src/brand.js
var brand = {
  name: current_default.name_zh,
  description: current_default.short_description_zh,
  tagline: current_default.tagline_zh,
  releaseId: current_default.release_id,
  logo: "/assets/brand/logo.png"
};

// miniapp/src/controller.js
var STATUS = { INITIALIZING: "\u6B63\u5728\u51C6\u5907\u6574\u7406\u4F1A\u8BDD", READY_FOR_INPUT: "\u4F1A\u8BDD\u5DF2\u5C31\u7EEA\uFF0C\u53EF\u4EE5\u63D0\u4EA4\u8D44\u6599", INPUT_RECEIVED: "\u8D44\u6599\u5DF2\u63A5\u6536\uFF0C\u7B49\u5F85\u5206\u6790", ANALYZING: "\u6B63\u5728\u7406\u89E3\u5168\u90E8\u5DF2\u63D0\u4EA4\u8D44\u6599", WAITING_CONFIRMATION: "\u89C4\u8303\u8349\u6848\u5DF2\u51C6\u5907\u597D\uFF0C\u8BF7\u786E\u8BA4", QUOTABLE: "\u65B9\u6848\u5DF2\u786E\u8BA4\uFF0C\u53EF\u4EE5\u9884\u4F30\u8D39\u7528", AWAITING_PAYMENT: "\u7B49\u5F85\u539F\u5E73\u53F0\u786E\u8BA4\u4ED8\u6B3E", BATCH_QUEUED: "\u5DF2\u6838\u5B9E\u4ED8\u6B3E\uFF0C\u7B49\u5F85\u6574\u7406", BATCH_RUNNING: "\u6B63\u5728\u6279\u91CF\u6574\u7406", PERSISTING_RESULTS: "\u6B63\u5728\u4FDD\u5B58\u5E76\u6838\u9A8C\u7ED3\u679C", RELEASING_RUNTIME: "\u7ED3\u679C\u4E0E\u4EFB\u52A1\u73AF\u5883\u5206\u522B\u5904\u7406\uFF0C\u6B63\u5728\u6E05\u7406\u73AF\u5883", CLOSED: "\u4EFB\u52A1\u73AF\u5883\u5DF2\u6E05\u7406\uFF0C\u7ED3\u679C\u7EE7\u7EED\u4FDD\u7559", FAILED: "\u6574\u7406\u672A\u5B8C\u6210\uFF0C\u8BF7\u67E5\u770B\u8BA2\u5355\u4E0E\u552E\u540E", CANCELED: "\u6574\u7406\u5DF2\u505C\u6B62", INITIALIZATION_FAILED: "\u4F1A\u8BDD\u51C6\u5907\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5" };
var labels3 = { CONFIRMED: "\u670D\u52A1\u7AEF\u5DF2\u6838\u5B9E\u4ED8\u6B3E", PENDING: "\u7B49\u5F85\u4ED8\u6B3E\u786E\u8BA4", UNKNOWN: "\u72B6\u6001\u5F85\u6838\u5BF9", NOT_CREATED: "\u5C1A\u672A\u53D1\u8D77\u652F\u4ED8", DELIVERABLE: "\u7ED3\u679C\u53EF\u9886\u53D6", DELIVERED: "\u5DF2\u786E\u8BA4\u53D6\u7528", NONE: "\u65E0\u9000\u6B3E\u7533\u8BF7", SUCCEEDED: "\u5DF2\u5B8C\u6210", PROCESSING: "\u5904\u7406\u4E2D", REQUESTED: "\u5DF2\u7533\u8BF7", PARTIAL: "\u90E8\u5206\u9000\u6B3E", FULL: "\u5168\u989D\u9000\u6B3E", NOT_STARTED: "\u5C1A\u672A\u751F\u4EA7", IN_PROGRESS: "\u6B63\u5728\u5C65\u7EA6" };
var runEnabled = (order) => {
  var _a3;
  return ((_a3 = order == null ? void 0 : order.allowed_actions) == null ? void 0 : _a3.some((a) => a.action === "RUN" && a.enabled === true)) === true;
};
var checkoutEnabled = (order) => {
  var _a3;
  return ((_a3 = order == null ? void 0 : order.allowed_actions) == null ? void 0 : _a3.some((a) => a.action === "CHECKOUT" && a.enabled === true)) === true;
};
var writable2 = () => state.session && ["READY_FOR_INPUT", "INPUT_RECEIVED", "WAITING_CONFIRMATION", "QUOTABLE"].includes(state.session.status);
function values(record, schema) {
  return record.fields.map((f) => {
    var _a3, _b2;
    return { id: f.field_id, label: (_b2 = (_a3 = schema == null ? void 0 : schema.fields.find((x) => x.field_id === f.field_id)) == null ? void 0 : _a3.label) != null ? _b2 : f.field_id, value: f.typed_value === null ? "\u2014" : String(f.typed_value), status: f.status, evidence: f.evidence_ids };
  });
}
function recordView(record, schema) {
  const fields = values(record, schema);
  return __spreadProps(__spreadValues({}, record), { values: fields, keyValues: fields.slice(0, 5), moreFields: fields.length > 5 });
}
function createPage(page) {
  return {
    data: {
      page,
      brand,
      title: titles[page],
      loading: false,
      error: "",
      notice: "",
      authRequired: false,
      recovery: null,
      conflictVersions: "",
      canCheckout: false,
      canRun: false,
      canRefund: false,
      refundSummary: null,
      orderRecovery: null,
      tradeUnavailable: false,
      phase: "",
      ready: false,
      mode: "DISCOVER",
      goal: "",
      text: "",
      instruction: "",
      name: "",
      value: "",
      note: "",
      category: "\u8D44\u6599\u6574\u7406\u95EE\u9898",
      supportAccess: false,
      scopedIssue: false,
      reviewRuleOpen: false,
      reviewContext: null,
      reviewText: "",
      reviewPreview: null,
      reviewAcknowledged: false,
      bulkOpen: false,
      bulkOptions: [],
      bulkOption: null,
      bulkAction: "",
      bulkValue: "",
      bulkPreview: null,
      bulkAcknowledged: false,
      queryText: "",
      queryDisposition: "ALL",
      querySearchField: null,
      querySearchLabel: "\u5168\u90E8\u5B57\u6BB5",
      searchFieldsOpen: false,
      recordSearchFields: [],
      queryApplied: null,
      queryReceipt: null,
      queryDirty: false,
      recordColumnsOpen: false,
      recordColumnDraft: [],
      recordColumnViews: [],
      recordDispositions,
      matchedRecords: null,
      selectedColumns: 0,
      selectedColumnLabels: "",
      templateHistory: null,
      historyRows: [],
      historyCursor: null,
      historyTemplateId: "",
      privateVersion: null,
      privateFieldOpen: "",
      privateGlobalsOpen: false,
      privateApplied: false,
      privateName: "",
      uploadItems: [],
      eventChoice: null,
      sources: [],
      homeSources: [],
      sourceCount: 0,
      fields: [],
      fieldCards: [],
      previewColumns: [],
      previewRows: [],
      records: [],
      issues: [],
      files: [],
      tasks: [],
      templates: [],
      orders: [],
      nextCursor: null,
      selectedAction: "",
      selectedEvidence: "",
      filter: "",
      policy: null,
      quote: null,
      order: null,
      run: null,
      task: null,
      session: null,
      plan: null,
      proposal: null,
      evidence: null,
      decisionPreview: null,
      deletion: null,
      capability: null,
      counts: null,
      bindingId: null,
      contractId: null,
      consentId: null,
      primaryFiles: [],
      additionalFiles: [],
      moreFiles: false,
      expandedRecord: "",
      environment: environment(),
      canChooseOffice: !!config_generated_default[provider].approvedOfficePicker,
      change: null,
      changeAcknowledged: false,
      expandedChange: "",
      revisionGoal: "",
      revisionGoalDirty: false,
      draft: null,
      ruleViews: [],
      calculationViews: [],
      roundingSummary: "",
      fieldTypes,
      comparators,
      calculationModes,
      calculationOps,
      calcTarget: "",
      calcLeft: "",
      calcRight: "",
      calcGuard: "",
      calcMode: "DERIVE",
      calcOp: "FIELD",
      calcReason: "",
      calcConstant: "",
      calcGuardValue: "",
      calcMissingText: "",
      calculationOpen: false,
      ruleKind: "COMPARE",
      ruleField: "",
      ruleTarget: "",
      ruleComparator: "GE",
      ruleValue: "",
      templateEdit: false,
      reworkReady: false
    },
    onLoad(query = {}) {
      this.route = query;
      this.scopeOwner = state.accountId;
      this.pendingKeys = {};
      this.visible = true;
      this.localFile = null;
    },
    onShow() {
      this.visible = true;
      this.perform(async () => {
        if (!state.session && page !== "MP17" && page !== "MP18") await restore();
        await this.refresh();
      });
    },
    clearEvent() {
      this.sourceReview = null;
      if (this.data.eventChoice) this.setData({ eventChoice: null });
    },
    onHide() {
      var _a3, _b2;
      this.clearEvent();
      this.visible = false;
      clearTimeout(this.poller);
      clearIssueReviewPreview(this);
      clearBulkPreview(this);
      this.recordQueryEpoch = ((_a3 = this.recordQueryEpoch) != null ? _a3 : 0) + 1;
      this.issueRecordEpoch = ((_b2 = this.issueRecordEpoch) != null ? _b2 : 0) + 1;
    },
    onUnload() {
      var _a3, _b2;
      this.clearEvent();
      this.visible = false;
      clearTimeout(this.poller);
      this.localFile = null;
      clearIssueReviewPreview(this);
      clearBulkPreview(this);
      this.recordQueryEpoch = ((_a3 = this.recordQueryEpoch) != null ? _a3 : 0) + 1;
      this.issueRecordEpoch = ((_b2 = this.issueRecordEpoch) != null ? _b2 : 0) + 1;
    },
    async perform(fn) {
      var _a3, _b2;
      if (this.data.loading) return;
      this.setData({ loading: true, error: "" });
      try {
        await fn();
      } catch (e) {
        if (["ISSUE_REVIEW_SCOPE_STALE", "ISSUE_REVIEW_PREVIEW_STALE", "REWORK_SESSION_REQUIRED"].includes(e.code)) clearIssueReviewPreview(this);
        if (["DECISION_SCOPE_STALE", "DECISION_PREVIEW_STALE", "REWORK_SESSION_REQUIRED"].includes(e.code)) clearBulkPreview(this);
        if (["MP08", "MP09", "MP10"].includes(page) && [401, 403, 404, 410].includes(e.httpStatus)) {
          this.reviewKey = null;
          clearIssueReviewPreview(this);
          this.setData({ reviewContext: null, reviewText: "" });
          this.issueKey = null;
          this.issueRecordEpoch = ((_a3 = this.issueRecordEpoch) != null ? _a3 : 0) + 1;
          resetRecordQuery(this);
          this.setData({ issue: null, issues: [], issueFacts: [], issueRecordTitle: "", issueRecordSubtitle: "", issueRecordAvailable: false, excerpts: [], decisionPreview: null });
        }
        this.setData(__spreadValues({ error: (_b2 = e.message) != null ? _b2 : "\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002", authRequired: !!state.authRequired, conflictVersions: e.currentVersions ? Object.entries(e.currentVersions).map(([k, v]) => k + "\uFF1A" + v).join("\uFF1B") : this.data.conflictVersions }, e.requestId ? { notice: "\u8BF7\u6C42\u7F16\u53F7\uFF1A" + e.requestId } : {}));
      } finally {
        let uploadItems = this.data.uploadItems;
        try {
          uploadItems = uploadQueueView();
        } catch (e) {
          uploadItems = [];
        }
        this.setData({ loading: false, authRequired: !!state.authRequired, recovery: recoveryView(), uploadItems });
      }
    },
    key(action) {
      var _a3;
      return (_a3 = this.pendingKeys[action]) != null ? _a3 : this.pendingKeys[action] = uuid();
    },
    done(action) {
      delete this.pendingKeys[action];
    },
    async write(action, path2, body) {
      const r = await api(path2, "POST", body, this.key(action));
      this.done(action);
      return r;
    },
    onInput(e) {
      const field = e.currentTarget.dataset.field;
      if (field === "reviewText") clearIssueReviewPreview(this);
      if (field === "queryText" || field === "bulkValue") clearBulkPreview(this);
      if (field === "queryText") this.setData({ queryDirty: true });
      if (field === "revisionGoal") this.setData({ revisionGoalDirty: true });
      if (field === "goal" && writable2() && !state.task) state.draftGoal = e.detail.value;
      this.setData({ [field]: e.detail.value });
    },
    onChoice(e) {
      var _a3;
      if (page === "MP10" && !this.data.reworkReady) return;
      this.setData({ selectedAction: e.currentTarget.dataset.action, selectedEvidence: (_a3 = e.currentTarget.dataset.id) != null ? _a3 : "", decisionPreview: null });
    },
    onMode(e) {
      if (state.task) return;
      this.setData({ mode: e.currentTarget.dataset.mode });
    },
    loadEditor(schema, key) {
      var _a3, _b2;
      if (this.editorKey === key) {
        this.setData(editorView(clone(this.data.draft)));
        return;
      }
      this.editorKey = key;
      this.setData({ expandedField: (_b2 = (_a3 = schema.fields[0]) == null ? void 0 : _a3.field_id) != null ? _b2 : "" });
      this.originalSchema = clone(schema);
      this.setData(editorView(clone(schema)));
    },
    onSchemaInput(e) {
      var _a3, _b2;
      const { id, property } = e.currentTarget.dataset, draft = clone(this.data.draft), field = draft.fields.find((f) => f.field_id === id), value = e.detail.value;
      if (field) {
        if (property === "enum_values") field.enum_values = value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
        else if (property === "text_format_pattern") {
          if (!["TEXT", "ENUM"].includes(field.type)) {
            this.setData({ error: "\u6587\u672C\u683C\u5F0F\u53EA\u9002\u7528\u4E8E\u6587\u672C\u6216\u679A\u4E3E\u3002" });
            return;
          }
          if (value === "") delete field.text_format;
          else field.text_format = { version: "P07-TEXT-FORMAT-1", pattern: value, max_codepoints: (_b2 = (_a3 = field.text_format) == null ? void 0 : _a3.max_codepoints) != null ? _b2 : 64 };
        } else if (property === "text_format_limit") {
          if (!/^[1-9][0-9]{0,3}$/.test(value) || Number(value) > 1024) {
            this.setData({ error: "\u6587\u672C\u683C\u5F0F\u957F\u5EA6\u8BF7\u586B\u5199 1 \u81F3 1024\u3002" });
            return;
          }
          if (!field.text_format) {
            this.setData({ error: "\u8BF7\u5148\u586B\u5199\u6574\u503C\u683C\u5F0F\u3002" });
            return;
          }
          field.text_format.max_codepoints = Number(value);
        } else if (property === "scale") {
          if (value !== "" && (!/^\d+$/.test(value) || Number(value) > 18)) {
            this.setData({ error: "\u5C0F\u6570\u4F4D\u6570\u8BF7\u586B\u5199 0 \u81F3 18\u3002" });
            return;
          }
          field.scale = value === "" ? null : Number(value);
        } else field[property] = property === "unit" && value === "" ? null : value;
      } else draft[property] = value;
      this.setData(editorView(draft));
    },
    async ensureTask() {
      var _a3;
      if (!writable2()) throw new Error("\u8BF7\u5148\u65B0\u5EFA\u4F1A\u8BDD\uFF0C\u5E76\u7B49\u5F85\u51C6\u5907\u5B8C\u6210\u3002");
      if (!state.task) {
        const goal = (_a3 = state.draftGoal) != null ? _a3 : this.data.goal;
        state.task = await this.write("create-task", "/tasks", __spreadValues({ mode: this.data.mode, client_request_id: this.key("task-request"), agent_session_id: state.session.session_id }, goal ? { optional_goal: goal } : {}));
        state.draftGoal = "";
        remember();
      }
      return refreshTask();
    },
    async readOriginalRecovery() {
      this.setData({ orderRecovery: null, canCheckout: false, canRun: false });
      if (state.order) this.setData({ orderRecovery: originalOrderRecovery(await businessTransport("/orders/" + state.order.order_id + "/recovery"), state.order.order_id) });
    },
    async refresh() {
      var _a3, _b2, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E, _F, _G, _H, _I, _J, _K, _L;
      this.clearEvent();
      if (page === "MP16") this.setData({ canRefund: false, refundSummary: null, canCheckout: false, canRun: false });
      await authenticate();
      if (this.scopeOwner && this.scopeOwner !== state.accountId) {
        this.reviewKey = null;
        this.reviewEpoch = ((_a3 = this.reviewEpoch) != null ? _a3 : 0) + 1;
        this.route = {};
        this.pendingKeys = {};
        this.editorKey = null;
        this.originalSchema = null;
        this.localFile = null;
        this.lastDownload = null;
        this.issueKey = null;
        this.schemaRun = null;
        this.recordQueryKey = null;
        this.recordQueryEpoch = ((_b2 = this.recordQueryEpoch) != null ? _b2 : 0) + 1;
        const cleared = Object.fromEntries(Object.entries(this.data).map(([key, value]) => [key, Array.isArray(value) ? [] : typeof value === "boolean" ? false : typeof value === "string" ? "" : null]));
        this.setData(__spreadProps(__spreadValues(__spreadValues({}, cleared), createPage(page).data), { notice: "\u5F53\u524D\u8D26\u53F7\u5DF2\u53D8\u66F4\uFF0C\u5DF2\u6E05\u7A7A\u672C\u9875\u8349\u7A3F\uFF1B\u65E7\u8D26\u53F7\u7684\u5F85\u6838\u5BF9\u52A8\u4F5C\u4E0D\u4F1A\u5728\u65B0\u8D26\u53F7\u91CD\u653E\u3002" }));
      }
      this.scopeOwner = state.accountId;
      this.setData({ authRequired: !!state.authRequired, recovery: recoveryView() });
      if (pendingRecovery()) return;
      if (this.route.template && page === "MP07") {
        const t = await api("/private-templates/" + this.route.template);
        state.selectedTemplate = t;
        this.setData({ templateEdit: true, name: t.name });
        this.loadEditor(t.schema, "private:" + t.template_id + ":" + t.version);
        return;
      }
      if (this.route.task && ((_c = state.task) == null ? void 0 : _c.task_id) !== this.route.task) {
        state.task = await api("/tasks/" + this.route.task);
        state.session = await api("/agent-sessions/" + state.task.agent_session_id);
        state.run = null;
        state.quote = null;
        state.confirmation = null;
        state.proposal = null;
        state.order = null;
      }
      if (this.route.run && ((_d = state.run) == null ? void 0 : _d.run_id) !== this.route.run) state.run = await api("/runs/" + this.route.run);
      if (this.route.order) {
        state.order = await api("/orders/" + this.route.order);
        const c = await orderContext(state.order.order_id);
        if (((_e = state.task) == null ? void 0 : _e.task_id) !== c.task_id) {
          state.task = await api("/tasks/" + c.task_id);
          state.session = await api("/agent-sessions/" + c.session_id);
          state.run = c.run_id ? await api("/runs/" + c.run_id) : null;
          state.quote = null;
          state.confirmation = null;
          state.proposal = null;
        }
      }
      if (state.session) {
        state.session = await api("/agent-sessions/" + state.session.session_id);
        if (state.session.required_input_mode === "PROVIDED") state.draftMode = "PROVIDED";
      }
      if (state.task) await refreshTask();
      if (state.task && ["MP01", "MP02", "MP03"].includes(page)) this.setData({ uploadItems: await refreshUploads() });
      if (state.correction && !state.task) this.setData({ mode: "PROVIDED", notice: "\u8FD9\u662F\u539F\u5355\u7EA0\u9519\u7684\u65B0\u4F1A\u8BDD\u3002\u8BF7\u91CD\u4F20\u9700\u8981\u6838\u5BF9\u7684\u539F\u59CB\u8D44\u6599\uFF0C\u5206\u6790\u786E\u8BA4\u540E\u518D\u63D0\u4EA4\u9650\u65F6\u552E\u540E\u5BA1\u6838\uFF1B\u5BA1\u6838\u901A\u8FC7\u524D\u4E0D\u6536\u53D6\u7B2C\u4E8C\u6B21\u8D39\u7528\u3002" });
      const env = environment();
      if (!state.capability || ["MP04", "MP16"].includes(page)) state.capability = await api("/capabilities?" + Object.entries(env).map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&"), "GET", null, null, true);
      const sources = eventRows(((_g = (_f = state.task) == null ? void 0 : _f.sources) != null ? _g : []).map(sourceView), state.correction), homeSources = sources.filter((s) => s.role !== "TEMPLATE");
      this.setData({
        session: state.session,
        task: state.task,
        sources,
        homeSources: homeSources.slice(0, 3),
        sourceCount: homeSources.length,
        goal: (_j = (_i = (_h = state.task) == null ? void 0 : _h.goal) != null ? _i : state.draftGoal) != null ? _j : "",
        ready: !!writable2(),
        mode: (_m = (_l = (_k = state.task) == null ? void 0 : _k.mode) != null ? _l : state.draftMode) != null ? _m : this.data.mode,
        phase: (_o = STATUS[(_n = state.session) == null ? void 0 : _n.status]) != null ? _o : "\u5148\u65B0\u5EFA\u4F1A\u8BDD\uFF0C\u51C6\u5907\u597D\u540E\u518D\u6DFB\u52A0\u8D44\u6599\u3002",
        capability: state.capability
      });
      if (page === "MP03") {
        const standard = state.task ? await api("/tasks/" + state.task.task_id + "/standard") : null, applied = appliedPrivateView(standard);
        state.privateApplied = applied ? { task_id: state.task.task_id, version_id: applied.template_version_id } : null;
        if (!state.selectedPrivateVersion && applied) state.selectedPrivateVersion = applied;
        const selected = state.selectedPrivateVersion;
        this.setData({ fields: (_r = (_q = selected == null ? void 0 : selected.schema.fields) != null ? _q : (_p = standard == null ? void 0 : standard.schema) == null ? void 0 : _p.fields) != null ? _r : [], name: (_s = selected == null ? void 0 : selected.name) != null ? _s : "", privateVersion: selected != null ? selected : null, privateApplied: !!applied && (selected == null ? void 0 : selected.template_version_id) === applied.template_version_id && (selected == null ? void 0 : selected.content_sha256) === applied.content_sha256 });
      }
      if (["MP03", "MP06", "MP07"].includes(page) && state.task) {
        if (!(page === "MP03" && state.selectedPrivateVersion) && (((_t = state.session) == null ? void 0 : _t.status) === "WAITING_CONFIRMATION" || ((_u = state.session) == null ? void 0 : _u.status) === "QUOTABLE")) {
          state.proposal = await api("/tasks/" + state.task.task_id + "/schema-proposal");
          const diff = changeView(state.proposal), sameChange = ((_v = this.data.change) == null ? void 0 : _v.sha256) === (diff == null ? void 0 : diff.sha256);
          this.setData({ change: diff, changeAcknowledged: sameChange ? this.data.changeAcknowledged : false, expandedChange: sameChange ? this.data.expandedChange : "" });
          if (!this.data.revisionGoalDirty) this.setData({ revisionGoal: (_w = state.task.goal) != null ? _w : "" });
          this.setData(__spreadProps(__spreadValues({
            proposal: state.proposal,
            fields: state.proposal.schema.fields,
            fieldCards: fieldExamples(state.proposal.schema.fields),
            calculationViews: state.proposal.schema.fields.filter((f) => f.value_rule).map((f) => ({ field_id: f.field_id, label: f.label, summary: describeCalculation(f.value_rule, state.proposal.schema.fields), reason: f.value_rule.reason, mode: f.value_rule.mode })),
            roundingSummary: { NONE: "\u4E0D\u5141\u8BB8\u820D\u5165", HALF_UP: "\u4E2D\u70B9\u8FDC\u79BB\u96F6", HALF_EVEN: "\u4E2D\u70B9\u53D6\u5076" }[state.proposal.schema.rounding]
          }, tableView(state.proposal.preview_records, state.proposal.schema)), {
            records: state.proposal.preview_records.map((r) => __spreadProps(__spreadValues({}, r), { values: values(r, state.proposal.schema) }))
          }));
        }
        if (page === "MP07" && state.proposal) this.loadEditor(state.proposal.schema, "proposal:" + state.proposal.proposal_id + ":" + state.proposal.version);
      }
      if (page === "MP04" && state.task) {
        const p = await readPlan();
        this.setData({ plan: p.plan, bindingId: p.binding_id, contractId: p.contract_id });
        const correction = await businessTransport("/tasks/" + state.task.task_id + "/correction");
        state.correction = correction.is_correction;
        this.setData({ correction });
        if (p.contract_id) state.confirmation = { contract_id: p.contract_id, contract_hash: p.contract_hash, confirmed_plan: p.plan };
        if (p.order_id || ((_x = state.order) == null ? void 0 : _x.order_id)) state.order = await api("/orders/" + ((_y = p.order_id) != null ? _y : state.order.order_id));
        await this.readOriginalRecovery();
        this.setData({ quote: state.quote, order: state.order, canRun: runEnabled(state.order), canCheckout: state.order ? checkoutEnabled(state.order) : ((_z = state.capability) == null ? void 0 : _z.commercial_enabled) === true && ((_A = state.quote) == null ? void 0 : _A.access_mode) === "PAID", tradeUnavailable: state.order ? ["NOT_CREATED", "PENDING"].includes(state.order.payment_status) && !checkoutEnabled(state.order) : ((_B = state.quote) == null ? void 0 : _B.access_mode) === "PAID" && ((_C = state.capability) == null ? void 0 : _C.commercial_enabled) !== true });
      }
      if (((_D = state.task) == null ? void 0 : _D.current_run_id) && !state.run) state.run = await api("/runs/" + state.task.current_run_id);
      if (state.run && ["MP05", "MP08", "MP09", "MP10", "MP12"].includes(page)) {
        state.run = await api("/runs/" + state.run.run_id);
        this.setData({ run: state.run, stageLabel: state.run.stage === "AGENT_BATCH" ? "\u6574\u7406\u4E0E\u6821\u9A8C" : state.run.execution_status === "SUCCEEDED" ? "\u7ED3\u679C\u5DF2\u4FDD\u5B58" : "\u7B49\u5F85\u5904\u7406" });
        if (state.run.result_version && (!state.resultSchema || this.schemaRun !== state.run.run_id + ":" + state.run.result_version)) {
          await resultSchema();
          this.schemaRun = state.run.run_id + ":" + state.run.result_version;
        }
        if (page === "MP08" && state.run.result_version) {
          await refreshRecordQuery(this);
          if (this.data.bulkOpen) await refreshBulkSession(this);
        }
        if (page === "MP09" && state.run.result_version) {
          const r = await api(`/runs/${state.run.run_id}/issues?result_version=${state.run.result_version}&limit=20${this.data.filter ? "&severity=" + this.data.filter : ""}`);
          this.setData({ issues: reviewIssueRows(r.issues), nextCursor: r.next_cursor, affected: r.affected_records });
        }
        if (page === "MP10") {
          const issue = state.selectedIssue;
          if (!issue) throw new Error("\u8BF7\u4ECE\u95EE\u9898\u5217\u8868\u9009\u62E9\u4E00\u9879\u3002");
          this.setData({ issue, scopedIssue: !!scopedReviewKind(issue), canUserValue: issue.allowed_decisions.includes("USER_VALUE"), canEvidence: issue.allowed_decisions.includes("CHOOSE_EVIDENCE"), canKeep: issue.allowed_decisions.includes("KEEP_UNRESOLVED") });
          if (this.data.scopedIssue) {
            await refreshIssueReview(this);
          } else {
            const recordKey = state.run.run_id + ":" + state.run.result_version + ":" + issue.issue_id;
            if (this.issueKey !== recordKey) {
              const owner = state.accountId, run = state.run, schema = state.resultSchema, epoch = this.issueRecordEpoch = ((_E = this.issueRecordEpoch) != null ? _E : 0) + 1;
              this.setData({ selectedAction: "", selectedEvidence: "", decisionPreview: null, issueRecordAvailable: false, issueFacts: [], issueRecordTitle: "", issueRecordSubtitle: "" });
              let record = null;
              if (issue.record_id) {
                const request2 = queryBody(run.result_version, { record_id: issue.record_id }), response = await queryRecords(run.run_id, request2);
                if (this.issueRecordEpoch !== epoch || state.accountId !== owner || ((_F = state.run) == null ? void 0 : _F.run_id) !== run.run_id || ((_G = state.run) == null ? void 0 : _G.result_version) !== run.result_version || state.selectedIssue !== issue) return;
                record = (_H = recordQueryView(response, run, schema, request2).records[0]) != null ? _H : null;
              }
              this.setData(issueView(issue, record, schema));
              this.issueKey = recordKey;
            }
            if (state.reworkSession && state.reworkForRun === state.run.run_id) {
              state.reworkSession = await api("/agent-sessions/" + state.reworkSession.session_id);
              this.setData({ reworkReady: state.reworkSession.status === "READY_FOR_INPUT", reworkPhase: STATUS[state.reworkSession.status] });
            } else this.setData({ reworkReady: false, reworkPhase: "\u5148\u660E\u786E\u51C6\u5907\u65B0\u7684\u8C03\u6574\u4F1A\u8BDD\uFF0C\u5B8C\u6210\u521D\u59CB\u5316\u540E\u518D\u63D0\u4EA4\u4FEE\u6539\u3002" });
            const excerpts = [];
            for (const id of issue.evidence_ids.slice(0, 8)) excerpts.push(await api("/evidence/" + id));
            this.setData({ excerpts });
          }
        }
        if (page === "MP12" && state.run.result_version) {
          const r = await api("/runs/" + state.run.run_id + "/artifacts"), names = ["result.xlsx", "standard.xlsx", "issues.xlsx"];
          this.setData({ files: r.artifacts, primaryFiles: names.map((name) => r.artifacts.find((f) => f.name === name)).filter(Boolean), additionalFiles: r.artifacts.filter((f) => !names.includes(f.name)), resultVersion: r.result_version });
        }
      }
      if (page === "MP11") {
        const id = this.route.evidence;
        if (!id) throw new Error("\u8BF7\u9009\u62E9\u9700\u8981\u67E5\u770B\u7684\u6765\u6E90\u6458\u5F55\u3002");
        this.setData({ evidence: await api("/evidence/" + id) });
      }
      if (page === "MP13") {
        const r = await api("/tasks?limit=20");
        this.setData({ tasks: r.items, nextCursor: r.next_cursor });
      }
      if (page === "MP14") {
        const r = await api("/private-templates?limit=20" + (this.data.name ? "&query=" + encodeURIComponent(this.data.name) : ""));
        this.setData({ templates: r.items, nextCursor: r.next_cursor });
      }
      if (page === "MP15") {
        const r = await api("/orders?limit=20");
        this.setData({ orders: r.items, nextCursor: r.next_cursor });
      }
      if (page === "MP16" && state.order) {
        state.order = await api("/orders/" + state.order.order_id);
        await this.readOriginalRecovery();
        this.setData({ order: state.order, refundSummary: refundSummaryView(state.order), canRefund: refundSummaryView(state.order).canRefund, canRun: runEnabled(state.order), canCheckout: checkoutEnabled(state.order), tradeUnavailable: ["NOT_CREATED", "PENDING"].includes(state.order.payment_status) && !checkoutEnabled(state.order), paymentLabel: labels3[state.order.payment_status], refundLabel: labels3[state.order.refund_status], fulfillmentLabel: labels3[state.order.fulfillment_status] });
      }
      if (page === "MP17") {
        this.setData({ policy: await api("/privacy/policies?environment=" + env.provider + "_" + env.os, "GET", null, null, true) });
        const deletionId = (_J = (_I = this.data.deletion) == null ? void 0 : _I.deletion_request_id) != null ? _J : deletionReference();
        if (deletionId) this.setData({ deletion: await api("/data-deletion-requests/" + deletionId) });
      }
      if (page === "MP18" && state.correction) this.setData({ category: "\u5E73\u53F0\u7EA0\u9519", notice: "\u8BF7\u8BF4\u660E\u539F\u8D44\u6599\u4E2D\u7684\u9057\u6F0F\u6216\u9519\u8BEF\uFF0C\u5E76\u9009\u62E9\u662F\u5426\u6388\u6743\u552E\u540E\u9650\u65F6\u6838\u5BF9\u5F53\u524D\u4EFB\u52A1\u3002\u5BA1\u6838\u53EA\u8986\u76D6\u5DF2\u786E\u8BA4\u7684\u539F\u8D44\u6599\u7EA0\u9519\u8303\u56F4\u3002" });
      remember();
      if (this.visible && (((_K = state.session) == null ? void 0 : _K.status) === "INITIALIZING" || ["MP08", "MP10"].includes(page) && ((_L = state.reworkSession) == null ? void 0 : _L.status) === "INITIALIZING" || page === "MP05" && state.session && !["CLOSED", "FAILED", "CANCELED", "INITIALIZATION_FAILED", "WAITING_CONFIRMATION", "QUOTABLE", "AWAITING_PAYMENT"].includes(state.session.status))) {
        clearTimeout(this.poller);
        this.poller = setTimeout(() => {
          if (this.visible) this.perform(() => this.refresh());
        }, 2500);
      }
    },
    onAction(e) {
      var _a3, _b2, _c, _d, _e, _f, _g, _h, _i, _j;
      const action = (_e = (_b2 = (_a3 = e.detail) == null ? void 0 : _a3.action) != null ? _b2 : e.action) != null ? _e : (_d = (_c = e.currentTarget) == null ? void 0 : _c.dataset) == null ? void 0 : _d.action, id = (_j = (_g = (_f = e.detail) == null ? void 0 : _f.id) != null ? _g : e.id) != null ? _j : (_i = (_h = e.currentTarget) == null ? void 0 : _h.dataset) == null ? void 0 : _i.id;
      this.perform(() => this.act(action, id));
    },
    async act(action, id) {
      var _a3, _b2, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A;
      const recoveryActions = ["reauthorize", "recover-original", "cancel-original", "acknowledge-recovery", "refresh"];
      if (!recoveryActions.includes(action) && pendingRecovery()) throw new Error("\u8BF7\u5148\u6838\u5BF9\u4E0A\u6B21\u63D0\u4EA4\u7684\u539F\u52A8\u4F5C\uFF0C\u5F53\u524D\u4E0D\u4F1A\u6E05\u9664\u8349\u7A3F\u6216\u518D\u6B21\u63D0\u4EA4\u3002");
      if (action === "confirm-event") {
        const review = this.sourceReview;
        this.clearEvent();
        if (page !== "MP02" || !this.visible || !review || this.scopeOwner !== state.accountId || id !== review.sourceId) throw new Error("\u8BF7\u5728\u5F53\u524D\u8D44\u6599\u4E0B\u91CD\u65B0\u786E\u8BA4\u3002");
        const body = eventBody(review, eventReview(state, this.data.task, id));
        const receipt = await this.write("event-" + id + "-" + review.version, "/tasks/" + review.taskId + "/sources", body);
        if (!this.visible || state.accountId !== review.owner || ((_a3 = state.task) == null ? void 0 : _a3.task_id) !== review.taskId || ((_b2 = state.session) == null ? void 0 : _b2.session_id) !== review.sessionId) return;
        state.proposal = null;
        state.confirmation = null;
        state.quote = null;
        await this.refresh();
        checkEventReceipt(review, receipt);
        if (!((_d = (_c = state.task) == null ? void 0 : _c.sources) == null ? void 0 : _d.some((s) => {
          var _a4;
          return s.source_id === receipt.received_source.source_id && ((_a4 = s.duplicate_relation) == null ? void 0 : _a4.original_source_id) === id;
        }))) throw new Error("\u8D44\u6599\u8303\u56F4\u5DF2\u53D8\u5316\uFF0C\u8BF7\u5148\u6838\u5BF9\u6E05\u5355\u3002");
        this.setData({ notice: "\u5DF2\u53E6\u8BA1\u4E00\u6B21\u3002\u5404\u6B21\u4E1A\u52A1\u5C06\u5206\u522B\u5206\u6790\uFF0C\u4E0D\u4F1A\u81EA\u52A8\u6263\u8D39\u3002" });
        return;
      }
      this.clearEvent();
      if (action === "cancel-event") return;
      if (action === "review-event") {
        if (page !== "MP02" || !this.visible || this.scopeOwner !== state.accountId) throw new Error("\u8BF7\u5148\u5237\u65B0\u5F53\u524D\u8D44\u6599\u6E05\u5355\u3002");
        const review = eventReview(state, this.data.task, id);
        this.sourceReview = review;
        this.setData({ eventChoice: { id, count: review.count, next: review.next }, notice: "" });
        return;
      }
      if (await issueReviewAction.call(this, action, id)) return;
      if (await bulkDecisionAction.call(this, action, id)) return;
      if (await recordQueryAction.call(this, action, id)) return;
      if (await privateSchemaAction.call(this, action, id)) return;
      if (action === "refresh") {
        if (!state.session) await restore();
        await this.refresh();
        return;
      }
      if (action === "reauthorize") {
        const result = await reauthenticate();
        if (!result.changed) await restore();
        await this.refresh();
        return;
      }
      if (action === "recover-original") {
        await recoverOriginal();
        this.setData({ recovery: recoveryView() });
        return;
      }
      if (action === "cancel-original") {
        if (!((_e = recoveryView()) == null ? void 0 : _e.canCancel) || !await confirm("\u505C\u6B62\u5C1A\u672A\u63D0\u4EA4\u7684\u539F\u8BF7\u6C42", "\u670D\u52A1\u7AEF\u5C06\u4E0E\u539F\u8BF7\u6C42\u6309\u76F8\u540C\u64CD\u4F5C\u9501\u6838\u5BF9\u3002\u5DF2\u63D0\u4EA4\u7684\u52A8\u4F5C\u4E0D\u4F1A\u88AB\u64A4\u56DE\uFF1B\u5C1A\u672A\u63D0\u4EA4\u7684\u539F\u6807\u8BC6\u5C06\u7981\u6B62\u8FDF\u5230\u6267\u884C\u3002\u8D44\u6599\u6B63\u6587\u672A\u4FDD\u5B58\u5728\u672C\u673A\uFF0C\u9700\u8981\u65F6\u7531\u4F60\u91CD\u65B0\u586B\u5199\u3002", "\u505C\u6B62\u539F\u8BF7\u6C42")) return;
        await recoverOriginal(true);
        this.setData({ recovery: recoveryView() });
        return;
      }
      if (action === "acknowledge-recovery") {
        if (!((_f = recoveryView()) == null ? void 0 : _f.canAcknowledge)) return;
        await acknowledgeRecovery();
        this.pendingKeys = {};
        this.route = {};
        this.editorKey = null;
        this.setData({ notice: "\u5DF2\u6838\u5BF9\u539F\u52A8\u4F5C\uFF0C\u91CD\u65B0\u8BFB\u53D6\u5F53\u524D\u8D44\u6E90\u3002\u6CA1\u6709\u91CD\u53D1\u63D0\u4EA4\u6216\u6253\u5F00\u6536\u94F6\u3002", recovery: null, error: "" });
        await this.refresh();
        return;
      }
      if (action === "upload-check") {
        await readUploadReceipt(id);
        this.setData({ uploadItems: uploadQueueView(), notice: "\u5DF2\u72EC\u7ACB\u6838\u5BF9\u539F\u6587\u4EF6\u5B57\u8282\u548C\u6458\u8981\uFF1B\u6CA1\u6709\u91CD\u65B0\u4E0A\u4F20\u3002" });
        return;
      }
      if (action === "upload-finish") {
        await finishOriginalUpload(id);
        this.setData({ notice: "\u539F\u6587\u4EF6\u5DF2\u5B8C\u6210\u5E76\u6838\u5BF9\u5173\u8054\uFF1B\u6CA1\u6709\u521B\u5EFA\u7B2C\u4E8C\u4E2A\u4E0A\u4F20\u3002" });
        await this.refresh();
        return;
      }
      if (action === "upload-abandon") {
        if (!await confirm("\u653E\u5F03\u672A\u5B8C\u6210\u7684\u539F\u4E0A\u4F20", "\u53EA\u653E\u5F03\u8FD9\u4E2A\u539Fupload\uFF1B\u5DF2\u5B8C\u6210\u539F\u4EF6\u4E0D\u80FD\u5728\u8FD9\u91CC\u5220\u9664\u3002\u672A\u5B8C\u6210\u63A5\u6536\u526F\u672C\u4F1A\u6E05\u7406\u5E76\u91CA\u653E\u5176\u9884\u7559\u989D\u5EA6\u3002", "\u653E\u5F03\u6B64\u4E0A\u4F20")) return;
        await abandonOriginalUpload(id);
        await this.refresh();
        return;
      }
      if (action === "upload-resume") {
        const receipt = await readUploadReceipt(id);
        if (!receipt.can_resume) throw new Error("\u539F\u4E0A\u4F20\u5F53\u524D\u4E0D\u80FD\u7EED\u4F20\uFF0C\u8BF7\u5148\u6838\u5BF9\u56DE\u6267\u3002");
        if (!((_g = state.capability) == null ? void 0 : _g.flags[receipt.role === "TEMPLATE" ? "template_input" : "file_input"])) throw new Error("\u5F53\u524D\u73AF\u5883\u672A\u5F00\u653E\u6B64\u6587\u4EF6\u80FD\u529B\uFF0C\u4E0D\u80FD\u7EED\u4F20\u3002");
        const selected = receipt.mime.startsWith("image/") ? await chooseImage() : await chooseOffice();
        if (!selected.path) throw new Error("\u672A\u9009\u62E9\u539F\u6587\u4EF6\u3002");
        const bytes = await fileBytes(selected.path);
        await resumeOriginalUpload(id, selected.path, bytes.length, sha256(bytes));
        await finishOriginalUpload(id);
        await this.refresh();
        return;
      }
      if (action === "prepare-rework") {
        if (!state.run) throw new Error("\u8BF7\u4ECE\u539F\u7ED3\u679C\u9009\u62E9\u95EE\u9898\u3002");
        const r = await prepareRework(state.run.run_id, this.key("rework-session"), this.key("rework-request"), config_generated_default.skillReleaseId);
        state.reworkSession = { session_id: r.session_id };
        state.reworkForRun = state.run.run_id;
        this.done("rework-session");
        remember();
        await this.refresh();
        return;
      }
      if (action === "toggle-files") {
        this.setData({ moreFiles: !this.data.moreFiles });
        return;
      }
      if (action === "toggle-record") {
        this.setData({ expandedRecord: this.data.expandedRecord === id ? "" : id });
        return;
      }
      if (action === "edit-field") {
        this.setData({ expandedField: this.data.expandedField === id ? "" : id });
        return;
      }
      if (action === "prepare-correction") {
        const r = await businessTransport("/runs/" + state.run.run_id + "/correction-sessions", "POST", { client_request_id: this.key("correction-request"), skill_release_id: config_generated_default.skillReleaseId }, this.key("correction-session"));
        this.done("correction-session");
        clearDraft(true);
        state.correction = true;
        state.session = await api("/agent-sessions/" + r.session_id);
        remember();
        await navigate("MP01");
        return;
      }
      if (action === "start-correction") {
        const authorization = (_h = this.data.correction) == null ? void 0 : _h.authorization;
        if ((authorization == null ? void 0 : authorization.status) !== "APPROVED" || !((_i = state.quote) == null ? void 0 : _i.quote_id)) throw new Error("\u8BF7\u5148\u67E5\u770B\u4F30\u8D39\uFF0C\u5E76\u7B49\u5F85\u539F\u5355\u7EA0\u9519\u5BA1\u6838\u901A\u8FC7\u3002");
        const p = await readPlan();
        state.run = await businessTransport("/corrections/" + authorization.authorization_id + "/runs", "POST", { session_id: state.session.session_id, contract_id: p.contract_id, plan_hash: p.plan.plan_hash, quote_id: state.quote.quote_id }, this.key("start-correction"));
        this.done("start-correction");
        remember();
        await navigate("MP05");
        return;
      }
      if (action === "toggle-calculation") {
        this.setData({ calculationOpen: !this.data.calculationOpen });
        return;
      }
      if (action == null ? void 0 : action.startsWith("calc-mode-")) {
        this.setData({ calcMode: action.slice(10) });
        return;
      }
      if (action == null ? void 0 : action.startsWith("calc-op-")) {
        this.setData({ calcOp: action.slice(8) });
        return;
      }
      if (["calc-target", "calc-left", "calc-right", "calc-guard"].includes(action)) {
        const key = { "calc-target": "calcTarget", "calc-left": "calcLeft", "calc-right": "calcRight", "calc-guard": "calcGuard" }[action];
        this.setData({ [key]: id });
        return;
      }
      if (action == null ? void 0 : action.startsWith("rounding-")) {
        const rounding = action.slice(9);
        if (!["NONE", "HALF_UP", "HALF_EVEN"].includes(rounding)) throw new Error("\u4E0D\u652F\u6301\u6B64\u820D\u5165\u7B56\u7565\u3002");
        const draft = clone(this.data.draft);
        draft.rounding = rounding;
        this.setData(editorView(draft));
        return;
      }
      if (action === "apply-calculation") {
        const draft = clone(this.data.draft);
        if (!draft) throw new Error("\u8BF7\u5148\u8F7D\u5165\u89C4\u8303\u3002");
        const rule = valueRuleFromForm(draft, this.data, uuid()), target = draft.fields.find((f) => f.field_id === this.data.calcTarget);
        if (target.value_rule && !await confirm("\u66FF\u6362\u5DF2\u8BBE\u8BA1\u7B97\u89C4\u5219", "\u53EA\u66FF\u6362\u672C\u5B57\u6BB5\u8349\u7A3F\u89C4\u5219\u3002\u63D0\u4EA4\u540E\u987B\u91CD\u65B0\u5206\u6790\u3001\u91C7\u7528\u5E76\u786E\u8BA4\uFF1B\u5386\u53F2\u7ED3\u679C\u4E0D\u53D8\u3002", "\u66FF\u6362\u8349\u7A3F\u89C4\u5219")) return;
        target.value_rule = rule;
        this.setData(__spreadProps(__spreadValues({}, editorView(draft)), { notice: "\u8BA1\u7B97\u89C4\u5219\u5DF2\u52A0\u5165\u8349\u7A3F\uFF0C\u670D\u52A1\u7AEF\u4ECD\u987B\u6838\u9A8C\u5355\u4F4D\u3001\u7CBE\u5EA6\u3001\u4F9D\u8D56\u548C\u9884\u7B97\uFF1B\u672A\u751F\u6210\u6216\u4FEE\u6539\u4EFB\u4F55\u4E8B\u5B9E\u3002" }));
        return;
      }
      if (action === "clear-calculation") {
        const draft = clone(this.data.draft), target = draft == null ? void 0 : draft.fields.find((f) => f.field_id === id);
        if (!(target == null ? void 0 : target.value_rule)) return;
        if (!await confirm("\u6E05\u9664\u5B57\u6BB5\u8BA1\u7B97\u89C4\u5219", "\u53EA\u79FB\u9664\u6B64\u8349\u7A3F\u89C4\u5219\uFF0C\u63D0\u4EA4\u540E\u987B\u91CD\u65B0\u5206\u6790\u786E\u8BA4\u3002\u4E0D\u4F1A\u81EA\u52A8\u5220\u6389\u5176\u4ED6\u5F15\u7528\u6216\u4FEE\u6539\u65E7\u7ED3\u679C\u3002", "\u6E05\u9664\u6B64\u89C4\u5219")) return;
        delete target.value_rule;
        this.setData(editorView(draft));
        return;
      }
      if (action === "add-field" || action === "remove-field" || action === "field-up" || action === "field-down" || (action == null ? void 0 : action.startsWith("field-toggle-")) || (action == null ? void 0 : action.startsWith("field-type-")) || action === "remove-rule" || action === "add-rule") {
        const draft = clone(this.data.draft);
        if (!draft) throw new Error("\u8BF7\u7B49\u5F85\u89C4\u8303\u52A0\u8F7D\u3002");
        const index = draft.fields.findIndex((f) => f.field_id === id), field = draft.fields[index];
        if (action === "add-field") {
          if (draft.fields.length >= 50) throw new Error("\u672C\u6B21\u89C4\u8303\u6700\u591A\u5305\u542B 50 \u4E2A\u5B57\u6BB5\u3002");
          draft.fields.push({ field_id: "field_" + uuid(), label: "\u65B0\u5B57\u6BB5 " + (draft.fields.length + 1), order: draft.fields.length, type: "TEXT", required: false, nullable: true, unit: null, description: "" });
        }
        if (action === "remove-field") {
          if (draft.fields.some((f) => f.field_id !== id && valueDependencies(f.value_rule).includes(id))) throw new Error("\u5176\u4ED6\u5DF2\u8BBE\u8BA1\u7B97\u4F9D\u8D56\u6B64\u5B57\u6BB5\uFF0C\u8BF7\u5148\u660E\u786E\u8C03\u6574\u76F8\u5E94\u89C4\u5219\u3002");
          if (draft.identity_keys.includes(id)) throw new Error("\u8BE5\u5B57\u6BB5\u7528\u4E8E\u8BC6\u522B\u8BB0\u5F55\uFF0C\u8BF7\u901A\u8FC7\u6587\u5B57\u8C03\u6574\u8BF4\u660E\u540C\u65F6\u4FEE\u6539\u8BC6\u522B\u89C4\u5219\u3002");
          draft.fields = draft.fields.filter((f) => f.field_id !== id);
        }
        if (action === "field-up" && index > 0) [draft.fields[index - 1], draft.fields[index]] = [draft.fields[index], draft.fields[index - 1]];
        if (action === "field-down" && index >= 0 && index < draft.fields.length - 1) [draft.fields[index + 1], draft.fields[index]] = [draft.fields[index], draft.fields[index + 1]];
        if ((action == null ? void 0 : action.startsWith("field-toggle-")) && field) {
          const property = action.slice(13);
          field[property] = !field[property];
        }
        if ((action == null ? void 0 : action.startsWith("field-type-")) && field) {
          const type = action.slice(11);
          if (field.value_rule) throw new Error("\u8BF7\u5148\u660E\u786E\u6E05\u9664\u8BA1\u7B97\u89C4\u5219\uFF0C\u518D\u5207\u6362\u5B57\u6BB5\u7C7B\u578B\uFF1B\u4E0D\u4F1A\u81EA\u52A8\u4E22\u5931\u89C4\u5219\u3002");
          if (field.text_format && !["TEXT", "ENUM"].includes(type)) throw new Error("\u8BF7\u5148\u660E\u786E\u6E05\u9664\u6587\u672C\u683C\u5F0F\uFF0C\u518D\u5207\u6362\u4E3A\u975E\u6587\u672C\u7C7B\u578B\uFF1B\u4E0D\u4F1A\u81EA\u52A8\u4E22\u5931\u5DF2\u8BBE\u7EA6\u675F\u3002");
          field.type = type;
          delete field.scale;
          delete field.enum_values;
          delete field.closed_enum;
          if (field.type === "ENUM") {
            field.enum_values = [];
            field.closed_enum = true;
          }
        }
        if (action === "remove-rule") draft.rules.splice(Number(id), 1);
        if (action === "add-rule") draft.rules.push(ruleFromForm(draft, this.data));
        draft.fields.forEach((f, i) => {
          f.order = i;
        });
        this.setData(editorView(draft));
        return;
      }
      if (action == null ? void 0 : action.startsWith("rule-kind-")) {
        this.setData({ ruleKind: action.slice(10) });
        return;
      }
      if (action == null ? void 0 : action.startsWith("rule-compare-")) {
        this.setData({ ruleComparator: action.slice(13) });
        return;
      }
      if (action === "rule-field" || action === "rule-target") {
        this.setData({ [action === "rule-field" ? "ruleField" : "ruleTarget"]: id });
        return;
      }
      if (action === "edit-template") {
        await navigate("MP07", { template: id });
        return;
      }
      if (action === "save-template-version") {
        if (!this.data.name.trim()) throw new Error("\u8BF7\u586B\u5199\u89C4\u8303\u540D\u79F0\u3002");
        if (!await confirm("\u4FDD\u5B58\u89C4\u8303\u7684\u65B0\u7248\u672C", "\u8BF7\u786E\u8BA4\u5B57\u6BB5\u8BF4\u660E\u548C\u89C4\u5219\u4E2D\u6CA1\u6709\u5177\u4F53\u8BB0\u5F55\u6216\u4E2A\u4EBA\u8D44\u6599\u3002\u5386\u53F2\u4EFB\u52A1\u4ECD\u4F7F\u7528\u5404\u81EA\u5DF2\u786E\u8BA4\u7684\u7248\u672C\u3002", "\u4FDD\u5B58\u65B0\u7248\u672C")) return;
        const policy2 = await api("/privacy/policies?environment=" + environment().provider + "_" + environment().os, "GET", null, null, true);
        const consent = await this.write("template-version-consent", "/privacy/consents", { policy_version: policy2.policy_version, scopes: ["SAVE_PRIVATE_TEMPLATE"], action: "GRANT" });
        const template = state.selectedTemplate;
        await this.write("template-version", "/private-templates/" + template.template_id + "/versions", { expected_template_version: template.version, name: this.data.name, schema: this.data.draft, policy_consent_id: consent.consent_id });
        await navigate("MP14");
        return;
      }
      if (action === "filter-blocker" || action === "filter-all") {
        this.setData({ filter: action === "filter-blocker" ? "BLOCKER" : "" });
        await this.refresh();
        return;
      }
      if (action === "mode-discover" || action === "mode-provided") {
        if (action === "mode-discover" && ((_j = state.session) == null ? void 0 : _j.required_input_mode) === "PROVIDED") throw new Error("\u672C\u6B21\u8303\u56F4\u590D\u6838\u5148\u6CBF\u7528\u539F\u89C4\u8303\u3002\u9700\u8981\u6539\u89C4\u5219\u8BF7\u5728\u5206\u6790\u540E\u660E\u786E\u8C03\u6574\u3002");
        if (state.task) throw new Error("\u5F53\u524D\u4EFB\u52A1\u5DF2\u7ECF\u63D0\u4EA4\uFF0C\u5207\u6362\u6A21\u5F0F\u8BF7\u65B0\u5EFA\u4F1A\u8BDD\u3002");
        state.draftMode = action === "mode-discover" ? "DISCOVER" : "PROVIDED";
        this.setData({ mode: state.draftMode });
        return;
      }
      if (action == null ? void 0 : action.startsWith("go-")) {
        await navigate(action.slice(3));
        return;
      }
      if (action === "new") {
        if (state.session && !["CLOSED", "FAILED", "CANCELED", "INITIALIZATION_FAILED"].includes(state.session.status)) {
          if (!await confirm("\u5DF2\u6709\u6574\u7406\u4F1A\u8BDD", "\u7EE7\u7EED\u65B0\u5EFA\u4F1A\u8BDD\u524D\u5173\u95ED\u5F53\u524D\u4F1A\u8BDD\u3002\u539F\u59CB\u8D44\u6599\u4F1A\u6E05\u7406\uFF0C\u5DF2\u4FDD\u5B58\u7ED3\u679C\u7EE7\u7EED\u4FDD\u7559\u3002", "\u5173\u95ED\u5E76\u65B0\u5EFA")) return;
          await this.write("close-old", "/agent-sessions/" + state.session.session_id + "/close", { expected_version: state.session.version, reason: "\u7528\u6237\u65B0\u5EFA\u6574\u7406\u4F1A\u8BDD" });
        }
        clearDraft();
        const r = await this.write("new", "/agent-sessions", { client_request_id: this.key("session-request"), skill_release_id: config_generated_default.skillReleaseId });
        state.session = await api("/agent-sessions/" + r.session_id);
        this.setData({ text: "", goal: "", notice: "\u6B63\u5728\u51C6\u5907\u4F1A\u8BDD\uFF0C\u5B8C\u6210\u540E\u5373\u53EF\u63D0\u4EA4\u8D44\u6599\u3002" });
        await this.refresh();
        return;
      }
      if (action === "add-text") {
        const task = await this.ensureTask();
        if (!this.data.text.trim()) throw new Error("\u8BF7\u5148\u7C98\u8D34\u9700\u8981\u6574\u7406\u7684\u6587\u5B57\u3002");
        const added = await this.write("add-text", "/tasks/" + task.task_id + "/sources", { role: "SOURCE", text: this.data.text, expected_task_version: task.version });
        this.setData({ text: "", notice: added.reused_existing ? "\u6E05\u5355\u4E2D\u5DF2\u6709\u76F8\u540C\u5185\u5BB9\uFF0C\u672A\u91CD\u590D\u6DFB\u52A0\u3002\u82E5\u4EE3\u8868\u53E6\u4E00\u7B14\u4E1A\u52A1\uFF0C\u8BF7\u5728\u8BE5\u8D44\u6599\u4E0B\u9009\u62E9\u201C\u53E6\u8BA1\u4E00\u6B21\u201D\u3002" : "\u6587\u5B57\u8D44\u6599\u5DF2\u63A5\u6536\u3002" });
        await this.refresh();
        return;
      }
      if (action === "add-image" || action === "add-office" || action === "add-template") {
        if (!((_k = state.capability) == null ? void 0 : _k.flags[action === "add-template" ? "template_input" : "file_input"])) throw new Error("\u5F53\u524D\u5E73\u53F0\u6784\u5EFA\u5C1A\u672A\u5F00\u653E\u6587\u4EF6\u5165\u53E3\uFF0C\u53EF\u5148\u7C98\u8D34\u6587\u5B57\u3002");
        const task = await this.ensureTask(), selected = action === "add-image" ? await chooseImage() : await chooseOffice();
        if (!selected.path) throw new Error("\u672A\u9009\u62E9\u6587\u4EF6\u3002");
        const bytes = await fileBytes(selected.path), role = action === "add-template" ? "TEMPLATE" : "SOURCE";
        if (bytes.length > (role === "TEMPLATE" ? 5e6 : 2e7)) throw new Error("\u6587\u4EF6\u8D85\u8FC7\u672C\u6B21\u5927\u5C0F\u9650\u5236\u3002");
        const png = bytes[0] === 137 && bytes[1] === 80, jpeg = bytes[0] === 255 && bytes[1] === 216, pdf = bytes[0] === 37 && bytes[1] === 80, zip = bytes[0] === 80 && bytes[1] === 75;
        const ext = selected.name.toLowerCase().split(".").pop(), mime = png ? "image/png" : jpeg ? "image/jpeg" : pdf ? "application/pdf" : zip && ext === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : zip ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : ext === "csv" ? "text/csv" : "text/plain";
        await refreshUploads();
        const digest = sha256(bytes), existing = matchingUpload(role, bytes.length, digest);
        const same = role === "SOURCE" && task.sources.find((s) => s.role === "SOURCE" && s.status === "RECEIVED" && s.sha256 === digest && s.bytes === bytes.length);
        if (same) {
          if (existing) {
            const receipt = await readUploadReceipt(existing.upload_id);
            if (receipt.status !== "COMPLETED" || !receipt.linked || receipt.source_id !== same.source_id) throw new Error("\u539F\u4E0A\u4F20\u672A\u6838\u5B9E\uFF0C\u8BF7\u5148\u68C0\u67E5\u6587\u4EF6\u56DE\u6267\u3002");
          } else {
            const receipt = await this.write(
              "reuse-" + same.source_id + "-" + task.version,
              "/tasks/" + task.task_id + "/sources",
              { role: "SOURCE", source_id: same.source_id, expected_task_version: task.version }
            );
            if (!receipt.reused_existing || receipt.task_version !== task.version || ((_l = receipt.received_source) == null ? void 0 : _l.source_id) !== same.source_id || receipt.received_source.sha256 !== digest) throw new Error("\u6CA1\u6709\u6838\u5B9E\u539F\u8D44\u6599\uFF0C\u8BF7\u5237\u65B0\u6E05\u5355\u3002");
          }
          await this.refresh();
          if (((_m = state.task) == null ? void 0 : _m.task_id) !== task.task_id || !state.task.sources.some((s) => s.source_id === same.source_id && s.sha256 === digest)) throw new Error("\u5F53\u524D\u8D44\u6599\u8303\u56F4\u5DF2\u53D8\u5316\uFF0C\u8BF7\u6838\u5BF9\u6E05\u5355\u3002");
          this.setData({ notice: "\u5DF2\u6838\u5BF9\u6E05\u5355\u4E2D\u7684\u76F8\u540C\u8D44\u6599\uFF0C\u6CA1\u6709\u518D\u4E0A\u4F20\u3002\u82E5\u4EE3\u8868\u53E6\u4E00\u7B14\u4E1A\u52A1\uFF0C\u8BF7\u5728\u539F\u8D44\u6599\u4E0B\u9009\u62E9\u201C\u53E6\u8BA1\u4E00\u6B21\u201D\u3002" });
          return;
        }
        if (existing) {
          const receipt = await readUploadReceipt(existing.upload_id);
          if (receipt.can_resume) {
            if (!await confirm("\u627E\u5230\u540C\u4E00\u6587\u4EF6\u7684\u539F\u4E0A\u4F20", "\u6CBF\u7528\u539Fupload\u7EED\u4F20\uFF0C\u4E0D\u521B\u5EFA\u7B2C\u4E8C\u4E2A\u4E0A\u4F20\u3002\u670D\u52A1\u5668\u4F1A\u6838\u5BF9\u5927\u5C0F\u548C\u6458\u8981\u3002", "\u7EE7\u7EED\u539F\u4E0A\u4F20")) return;
            await resumeOriginalUpload(existing.upload_id, selected.path, bytes.length, digest);
            await finishOriginalUpload(existing.upload_id);
          } else if (receipt.status === "RECEIVED" || receipt.status === "COMPLETED") await finishOriginalUpload(existing.upload_id);
          else throw new Error("\u540C\u4E00\u539F\u4E0A\u4F20\u4ECD\u5F85\u6838\u5BF9\u6216\u5DF2\u635F\u574F\uFF0C\u8BF7\u5148\u67E5\u8BE2\u56DE\u6267\u6216\u660E\u786E\u653E\u5F03\u672A\u5B8C\u6210\u9879\u3002");
        } else {
          const grant = await this.write("upload-grant", "/tasks/" + task.task_id + "/upload-sessions", { name: selected.name, bytes: bytes.length, sha256: digest, mime, role });
          await transferOriginalUpload(selected.path, grant);
          await finishOriginalUpload(grant.upload_id);
        }
        if (action === "add-template") {
          state.selectedPrivateVersion = null;
          state.privateApplied = null;
        }
        await this.refresh();
        return;
      }
      if (action === "remove-source") {
        if (!await confirm("\u79FB\u9664\u8D44\u6599", "\u53EA\u4ECE\u5F53\u524D\u4EFB\u52A1\u7684\u786E\u8BA4\u8303\u56F4\u79FB\u9664\u6B64\u9879\uFF0C\u540E\u7EED\u65B9\u6848\u4E0E\u8D39\u7528\u9700\u8981\u91CD\u65B0\u786E\u8BA4\u3002", "\u79FB\u9664\u8D44\u6599")) return;
        await api("/tasks/" + state.task.task_id + "/sources/" + id + "?expected_task_version=" + state.task.version, "DELETE", null, this.key("remove-" + id));
        this.done("remove-" + id);
        await this.refresh();
        return;
      }
      if (action === "clear-sources") {
        if (!writable2()) throw new Error("\u5F53\u524D\u4F1A\u8BDD\u4E0D\u53EF\u8C03\u6574\u8D44\u6599\u3002");
        const sources = (_o = (_n = state.task) == null ? void 0 : _n.sources.filter((s) => s.role !== "TEMPLATE")) != null ? _o : [];
        if (!sources.length) return;
        if (!await confirm("\u6E05\u7A7A\u6765\u6E90\u8D44\u6599", "\u79FB\u9664\u672C\u6B21\u5168\u90E8\u6765\u6E90\u8D44\u6599\uFF1B\u89C4\u8303\u6587\u4EF6\u4FDD\u7559\u3002\u540E\u7EED\u65B9\u6848\u548C\u672A\u4ED8\u62A5\u4EF7\u9700\u8981\u91CD\u65B0\u786E\u8BA4\u3002", "\u6E05\u7A7A\u8D44\u6599")) return;
        try {
          for (const source of sources) {
            await refreshTask();
            await api("/tasks/" + state.task.task_id + "/sources/" + source.source_id + "?expected_task_version=" + state.task.version, "DELETE", null, this.key("remove-" + source.source_id));
            this.done("remove-" + source.source_id);
          }
        } finally {
          await this.refresh();
        }
        return;
      }
      if (action === "analyze") {
        if (state.selectedPrivateVersion && (((_p = state.privateApplied) == null ? void 0 : _p.task_id) !== ((_q = state.task) == null ? void 0 : _q.task_id) || ((_r = state.privateApplied) == null ? void 0 : _r.version_id) !== state.selectedPrivateVersion.template_version_id)) throw new Error("\u8BF7\u5148\u660E\u786E\u540C\u610F\u5C06\u6240\u9009\u7CBE\u786E\u89C4\u8303\u7248\u672C\u7528\u4E8E\u672C\u6B21\u4EFB\u52A1\u3002");
        const task = await this.ensureTask();
        if (!state.consent) {
          await navigate("MP17");
          this.setData({ notice: "\u8BF7\u5148\u9605\u8BFB\u5E76\u786E\u8BA4\u8D44\u6599\u5904\u7406\u7528\u9014\uFF0C\u518D\u56DE\u6765\u5F00\u59CB\u5206\u6790\u3002" });
          return;
        }
        await this.write("analyze", "/tasks/" + task.task_id + "/preflight", { agent_session_id: state.session.session_id, source_set_version: task.source_set_version, goal_version: task.goal_version });
        await navigate("MP05");
        return;
      }
      if (action === "toggle-change") {
        this.setData({ expandedChange: this.data.expandedChange === id ? "" : id });
        return;
      }
      if (action === "acknowledge-change") {
        if (!this.data.change) throw new Error("\u8BF7\u5148\u8BFB\u53D6\u5F53\u524D\u5B8C\u6574\u5DEE\u5F02\u3002");
        this.setData({ changeAcknowledged: !this.data.changeAcknowledged });
        return;
      }
      if (action === "adopt") {
        const p = state.proposal, t = await refreshTask();
        if (!p) throw new Error("\u89C4\u8303\u8349\u6848\u5C1A\u672A\u51C6\u5907\u597D\u3002");
        const change = (_s = p.change_preview) == null ? void 0 : _s.schema_change;
        if (change && (!this.data.changeAcknowledged || ((_t = this.data.change) == null ? void 0 : _t.sha256) !== change.sha256)) throw new Error("\u8BF7\u5C55\u5F00\u5BA1\u9605\u5B8C\u6574\u5DEE\u5F02\uFF0C\u6838\u5BF9\u6837\u672C\u4E0E\u672A\u77E5\u8303\u56F4\u540E\u660E\u786E\u786E\u8BA4\u3002");
        await this.write("adopt", "/tasks/" + t.task_id + "/schema-adoptions", __spreadProps(__spreadValues({}, change ? { expected_change_sha256: change.sha256 } : {}), { session_id: state.session.session_id, expected_proposal_version: p.version, expected_source_set_version: t.source_set_version, expected_goal_version: t.goal_version }));
        await navigate("MP04");
        return;
      }
      if (action === "revise-schema" || action === "save-schema-edit" || action === "revise-goal") {
        const p = state.proposal, t = state.task;
        if (!p || !t) throw new Error("\u8BF7\u5148\u8F7D\u5165\u5F53\u524D\u8349\u6848\u3002");
        let request2 = { expected_proposal_version: p.version, expected_task_version: t.version, expected_source_set_version: t.source_set_version, expected_goal_version: t.goal_version };
        if (action === "save-schema-edit") {
          const patch = schemaPatch(this.originalSchema, this.data.draft);
          if (!patch.length) throw new Error("\u8FD8\u6CA1\u6709\u4FEE\u6539\u5B57\u6BB5\u3001\u89C4\u5219\u6216\u884C\u5BF9\u8C61\u3002");
          request2 = __spreadProps(__spreadValues({}, request2), { patch });
        } else if (action === "revise-goal") {
          if (!this.data.revisionGoalDirty || this.data.revisionGoal === ((_u = t.goal) != null ? _u : "")) throw new Error("\u7528\u9014\u5C1A\u672A\u6539\u53D8\u3002");
          request2 = __spreadProps(__spreadValues({}, request2), { new_goal: this.data.revisionGoal, instruction: "\u6309\u7528\u6237\u660E\u786E\u7684\u65B0\u7528\u9014\u91CD\u65B0\u5206\u6790\u5168\u90E8\u5DF2\u63D0\u4EA4\u8D44\u6599\uFF0C\u5E76\u63D0\u4EA4\u5B8C\u6574\u5DEE\u5F02\u4F9B\u786E\u8BA4\u3002" });
        } else {
          if (!this.data.instruction.trim()) throw new Error("\u8BF7\u8BF4\u660E\u9700\u8981\u8C03\u6574\u7684\u5B57\u6BB5\u3001\u89C4\u5219\u6216\u4E00\u884C\u4EE3\u8868\u7684\u5BF9\u8C61\u3002");
          request2 = __spreadProps(__spreadValues({}, request2), { instruction: this.data.instruction });
        }
        if (!await confirm("\u91CD\u65B0\u5206\u6790\u5E76\u4F7F\u65E7\u786E\u8BA4\u5931\u6548", "\u6B64\u4FEE\u6539\u4F7F\u7528\u672C\u4F1A\u8BDD\u5269\u4F59\u8C03\u6574\u989D\u5EA6\u3002\u65E7\u65B9\u6848\u3001\u91C7\u7528\u548C\u672A\u4ED8\u62A5\u4EF7\u4E0D\u80FD\u7EE7\u7EED\u4F7F\u7528\uFF1B\u91CD\u65B0\u5206\u6790\u540E\u9700\u660E\u786E\u5BA1\u9605\u5DEE\u5F02\u3001\u91C7\u7528\u89C4\u8303\u5E76\u786E\u8BA4\u65B0\u8D39\u7528\u3002", "\u63D0\u4EA4\u8C03\u6574")) return;
        await this.write(action, "/tasks/" + t.task_id + "/schema-proposal/revisions", request2);
        state.quote = null;
        state.confirmation = null;
        state.plan = null;
        state.proposal = null;
        this.setData({ change: null, changeAcknowledged: false, revisionGoalDirty: false, notice: "\u8C03\u6574\u5DF2\u63D0\u4EA4\uFF0C\u8BF7\u7B49\u5F85\u5168\u90E8\u8D44\u6599\u91CD\u65B0\u5206\u6790\uFF0C\u518D\u5BA1\u9605\u5DEE\u5F02\u3002" });
        await navigate("MP05");
        return;
      }
      if (action === "confirm-plan") {
        if (!state.consent) throw new Error("\u8BF7\u5148\u5728\u9690\u79C1\u4E0E\u6570\u636E\u7BA1\u7406\u4E2D\u786E\u8BA4\u8D44\u6599\u5904\u7406\u7528\u9014\u3002");
        const t = await refreshTask(), p = await readPlan();
        if (!p.binding_id) throw new Error("\u8BF7\u5148\u91C7\u7528\u672C\u6B21\u63A8\u8350\u89C4\u8303\u3002");
        if (p.contract_id) state.confirmation = { contract_id: p.contract_id, contract_hash: p.contract_hash, confirmed_plan: p.plan };
        else state.confirmation = await this.write("confirm-plan", "/tasks/" + t.task_id + "/confirmations", {
          session_id: state.session.session_id,
          plan_id: p.plan.plan_id,
          plan_version: p.plan.version,
          plan_hash: p.plan.plan_hash,
          binding_id: p.binding_id,
          policy_consent_id: state.consent,
          expected_versions: { task_version: t.version, source_set_version: t.source_set_version, goal_version: t.goal_version }
        });
        state.quote = await this.write("quote", "/tasks/" + t.task_id + "/quotes", { session_id: state.session.session_id, contract_id: state.confirmation.contract_id, confirmed_plan_id: p.plan.plan_id, plan_hash: p.plan.plan_hash, origin_environment: environment() });
        this.setData({ quote: state.quote, notice: state.quote.access_mode === "PAID" ? "\u8BF7\u6838\u5BF9\u8D39\u7528\u4E0E\u4EA4\u4ED8\u5185\u5BB9\uFF0C\u518D\u5230\u539F\u5E73\u53F0\u4ED8\u6B3E\u3002" : "\u5F53\u524D\u73AF\u5883\u5C1A\u672A\u5F00\u653E\u6536\u8D39\u6279\u91CF\u4EA7\u51FA\u3002" });
        await this.refresh();
        return;
      }
      if (action === "close-session") {
        if (!state.session || !await confirm("\u7ED3\u675F\u672C\u6B21\u4F1A\u8BDD", "\u5C06\u505C\u6B62\u5E76\u6E05\u7406\u672C\u6B21\u4E34\u65F6\u8D44\u6599\u4E0E\u73AF\u5883\u3002\u5DF2\u4FDD\u5B58\u7ED3\u679C\u4FDD\u7559\uFF1B\u82E5\u539F\u5E73\u53F0\u4E4B\u540E\u786E\u8BA4\u4ED8\u6B3E\uFF0C\u5C06\u6838\u5BF9\u539F\u8BA2\u5355\u9000\u6B3E\u3002", "\u7ED3\u675F\u4F1A\u8BDD")) return;
        await this.write("close-session", "/agent-sessions/" + state.session.session_id + "/close", { expected_version: state.session.version, reason: "\u7528\u6237\u7ED3\u675F\u672C\u6B21\u4F1A\u8BDD" });
        await this.refresh();
        return;
      }
      if (action === "reconfirm-original-order") {
        if (!state.order) throw new Error("\u8BF7\u5148\u67E5\u8BE2\u539F\u8BA2\u5355\u3002");
        const originalId = state.order.order_id;
        await this.readOriginalRecovery();
        const original = this.data.orderRecovery;
        if (!(original == null ? void 0 : original.canReconfirm)) throw new Error("\u539F\u5355\u5C1A\u4E0D\u80FD\u5B89\u5168\u91CD\u786E\u8BA4\uFF0C\u8BF7\u5148\u6838\u5BF9\u4ED8\u6B3E\uFF0F\u5173\u5355\u4E8B\u5B9E\u3002");
        if (!await confirm("\u505C\u6B62\u65E7\u5355\u65B0\u6536\u94F6\u5E76\u91CD\u65B0\u786E\u8BA4", "\u6B64\u64CD\u4F5C\u6D88\u8017\u539F\u4F1A\u8BDD\u5269\u4F59\u8C03\u6574\u989D\u5EA6\uFF0C\u4E0D\u5EF6\u957F\u95F2\u7F6E\u671F\u9650\u3002\u65E7\u5355\u6C38\u4E45\u53EA\u67E5\uFF0C\u4E0D\u4F1A\u590D\u7528\u65E7\u8BA2\u5355\u3001\u81EA\u52A8\u4ED8\u6B3E\u6216\u8DE8\u5E73\u53F0\u4ED8\u6B3E\u3002\u9700\u91CD\u65B0\u5206\u6790\u5168\u90E8\u8D44\u6599\u3001\u5BA1\u9605\u5DEE\u5F02\u3001\u91C7\u7528\u89C4\u8303\u5E76\u660E\u786E\u65B0\u8D39\u7528\uFF1B\u665A\u5230\u4ED8\u6B3E\u4ECD\u6309\u539F\u8BA2\u5355\u4E8B\u5B9E\u5904\u7F6E\u3002", "\u660E\u786E\u91CD\u65B0\u5206\u6790\u4E0E\u786E\u8BA4")) return;
        if (((_v = state.order) == null ? void 0 : _v.order_id) !== originalId || original.order_id !== originalId) throw new Error("\u539F\u5355\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u8BFB\u53D6\u6062\u590D\u51ED\u636E\u3002");
        const result = await businessTransport("/orders/" + originalId + "/reconfirm", "POST", { expected_order_version: original.order_version, expected_task_version: original.task_version, expected_session_version: original.session_version, confirm: true }, this.key("reconfirm-original-order"));
        if ((result == null ? void 0 : result.order_id) !== originalId || result.old_order_reused !== false || result.batch_started !== false || [result.task_id, result.session_id, result.operation_id].some((id2) => typeof id2 !== "string" || !/^[a-f0-9-]{36}$/i.test(id2))) throw new Error("\u6062\u590D\u56DE\u6267\u4E0D\u53EF\u6838\u5BF9\uFF0C\u8BF7\u67E5\u8BE2\u539F\u52A8\u4F5C\uFF0C\u4E0D\u80FD\u91CD\u590D\u63D0\u4EA4\u3002");
        this.done("reconfirm-original-order");
        state.quote = null;
        state.confirmation = null;
        state.plan = null;
        state.proposal = null;
        state.order = null;
        state.run = null;
        this.route = {};
        this.setData({ order: null, orderRecovery: null, canRun: false, canCheckout: false, notice: "\u65E7\u5355\u5DF2\u505C\u6B62\u65B0\u6536\u94F6\uFF0C\u6B63\u5728\u91CD\u65B0\u5206\u6790\u3002\u5B8C\u6210\u540E\u8BF7\u5BA1\u9605\u5DEE\u5F02\u3001\u91CD\u65B0\u786E\u8BA4\u8D39\u7528\uFF1B\u672A\u81EA\u52A8\u4ED8\u6B3E\u3002" });
        state.task = await api("/tasks/" + result.task_id);
        state.session = await api("/agent-sessions/" + result.session_id);
        remember();
        await navigate("MP05");
        return;
      }
      if (action === "checkout" || action === "continue-checkout") {
        if (state.correction) throw new Error("\u539F\u5355\u7EA0\u9519\u8BF7\u8D70\u552E\u540E\u5BA1\u6838\u4E0E\u539F\u5B9E\u4ED8\u6743\u76CA\u6838\u9A8C\u3002");
        if (!state.order) {
          if (!((_w = state.quote) == null ? void 0 : _w.quote_id) || !state.confirmation) throw new Error("\u8BF7\u5148\u786E\u8BA4\u5F53\u524D\u65B9\u6848\u4E0E\u8D39\u7528\u3002");
          state.order = await this.write("order", "/orders", { quote_id: state.quote.quote_id, contract_hash: state.confirmation.contract_hash });
          remember();
        }
        state.order = await api("/orders/" + state.order.order_id);
        remember();
        if (!checkoutEnabled(state.order)) throw new Error("\u5F53\u524D\u539F\u8BA2\u5355\u4E0D\u80FD\u7EE7\u7EED\u6536\u94F6\uFF0C\u8BF7\u67E5\u8BE2\u539F\u5355\u6216\u8054\u7CFB\u552E\u540E\uFF1B\u4E0D\u4F1A\u6539\u7528\u5176\u4ED6\u5E73\u53F0\u4ED8\u6B3E\u3002");
        const checkout = await this.write("checkout", "/orders/" + state.order.order_id + "/checkout", { expected_channel: provider });
        try {
          await pay(checkout.provider_checkout_payload);
        } finally {
          state.order = await api("/orders/" + state.order.order_id);
          remember();
          this.setData({ order: state.order, orderRecovery: null, canRun: runEnabled(state.order), canCheckout: checkoutEnabled(state.order), tradeUnavailable: ["NOT_CREATED", "PENDING"].includes(state.order.payment_status) && !checkoutEnabled(state.order), notice: "\u6536\u94F6\u64CD\u4F5C\u5DF2\u8FD4\u56DE\u3002\u662F\u5426\u5B9E\u4ED8\u4EE5\u539F\u5E73\u53F0\u67E5\u5355\u4E3A\u51C6\u3002" });
        }
        return;
      }
      if (action === "start-run") {
        if (!state.order) throw new Error("\u8BF7\u5148\u67E5\u8BE2\u539F\u8BA2\u5355\u3002");
        state.order = await api("/orders/" + state.order.order_id);
        if (!runEnabled(state.order)) throw new Error("\u5F53\u524D\u539F\u5B9E\u4ED8\u6743\u76CA\u4E0D\u80FD\u65B0\u5F00\u751F\u4EA7\uFF0C\u8BF7\u6838\u5BF9\u539F\u8BA2\u5355\u3001\u9000\u6B3E\u53CA\u4EFB\u52A1\u72B6\u6001\u3002");
        const context = await orderContext(state.order.order_id);
        state.task = await api("/tasks/" + context.task_id);
        state.session = await api("/agent-sessions/" + context.session_id);
        const p = await readPlan();
        state.run = await this.write("start-run", "/tasks/" + state.task.task_id + "/runs", { session_id: state.session.session_id, contract_id: p.contract_id, order_id: state.order.order_id, confirmed_plan_hash: p.plan.plan_hash });
        remember();
        await navigate("MP05");
        return;
      }
      if (action === "view-task") {
        state.task = await api("/tasks/" + id);
        state.session = await api("/agent-sessions/" + state.task.agent_session_id);
        state.run = null;
        state.proposal = null;
        remember();
        await navigate(state.task.current_result_version ? "MP08" : "MP05");
        return;
      }
      if (action === "view-order") {
        state.order = await api("/orders/" + id);
        const c = await orderContext(id);
        state.task = await api("/tasks/" + c.task_id);
        state.session = await api("/agent-sessions/" + c.session_id);
        state.run = null;
        state.proposal = null;
        state.quote = null;
        state.confirmation = null;
        state.resultSchema = null;
        remember();
        await navigate("MP16", { order: id });
        return;
      }
      if (action === "issue") {
        state.selectedIssue = this.data.issues.find((i) => i.issue_id === id);
        await navigate("MP10");
        return;
      }
      if (action === "evidence") {
        await navigate("MP11", { evidence: id });
        return;
      }
      if (action === "decision-preview") {
        const i = this.data.issue;
        if (!this.data.selectedAction) throw new Error("\u8BF7\u9009\u62E9\u8865\u5145\u3001\u6765\u6E90\u9009\u9879\u6216\u7EE7\u7EED\u4FDD\u7559\u5F85\u786E\u8BA4\u3002");
        let d = { issue_id: i.issue_id, record_id: i.record_id, field_id: i.field_id, action: this.data.selectedAction };
        if (d.action === "USER_VALUE") {
          if (!this.data.value.trim()) throw new Error("\u8BF7\u8F93\u5165\u660E\u786E\u7684\u8865\u5145\u503C\u3002");
          const field = (_x = state.resultSchema) == null ? void 0 : _x.fields.find((f) => f.field_id === i.field_id);
          let value = this.data.value;
          if ((field == null ? void 0 : field.type) === "INTEGER") {
            value = Number(value);
            if (!Number.isSafeInteger(value)) throw new Error("\u8BF7\u63D0\u4F9B\u6709\u6548\u7684\u5B89\u5168\u6574\u6570\u3002");
          }
          if ((field == null ? void 0 : field.type) === "BOOLEAN") {
            if (!["true", "false"].includes(value)) throw new Error("\u5E03\u5C14\u5B57\u6BB5\u586B\u5199 true \u6216 false\u3002");
            value = value === "true";
          }
          d.user_value = value;
        }
        if (d.action === "CHOOSE_EVIDENCE") d.evidence_id = this.data.selectedEvidence;
        const r = await this.write("decision-preview", "/runs/" + state.run.run_id + "/decision-previews", { expected_result_version: state.run.result_version, decisions: [d], scope: { target_record_ids: [i.record_id] } });
        this.setData({ decisionPreview: r });
        return;
      }
      if (action === "decision-submit") {
        const p = this.data.decisionPreview;
        if (!p) throw new Error("\u8BF7\u5148\u9884\u89C8\u672C\u6B21\u4FEE\u6539\u5F71\u54CD\u3002");
        const r = await this.write("decision-submit", "/runs/" + state.run.run_id + "/decisions", { preview_id: p.preview_id, preview_hash: p.preview_hash, expected_result_version: state.run.result_version });
        clearDraft(true);
        state.session = await api("/agent-sessions/" + r.new_session_id);
        remember();
        await navigate("MP01");
        return;
      }
      if (action === "copy-file-link") {
        if (!((_y = state.capability) == null ? void 0 : _y.flags.export)) throw new Error("\u5F53\u524D\u6784\u5EFA\u5C1A\u672A\u901A\u8FC7\u7ED3\u679C\u9886\u53D6\u80FD\u529B\u9A8C\u8BC1\u3002");
        const file = this.data.files.find((f) => f.artifact_id === id);
        if (!file) throw new Error("\u8BF7\u5237\u65B0\u6587\u4EF6\u5217\u8868\u3002");
        if (!await confirm("\u590D\u5236\u6B64\u6587\u4EF6\u7684\u77ED\u671F\u9886\u53D6\u94FE\u63A5", "\u6B64\u94FE\u63A5\u4E94\u5206\u949F\u5185\u6709\u6548\uFF0C\u6301\u6709\u94FE\u63A5\u7684\u4EBA\u53EF\u4EE5\u9886\u53D6\u8BE5\u6587\u4EF6\u3002\u8BF7\u53EA\u5728\u81EA\u5DF1\u7684\u8BBE\u5907\u6216\u53EF\u4FE1\u63A5\u6536\u65B9\u4F7F\u7528\u3002", "\u590D\u5236\u94FE\u63A5")) return;
        const link = await this.write("copy-link-" + id, "/artifacts/" + id + "/download-link", { expected_result_version: state.run.result_version });
        await copyFileLink(link.signed_url);
        this.setData({ notice: "\u5DF2\u590D\u5236\u4E94\u5206\u949F\u9886\u53D6\u94FE\u63A5\uFF0C\u53EF\u5728\u81EA\u5DF1\u7684\u6D4F\u89C8\u5668\u9886\u53D6\u6587\u4EF6\u3002\u5230\u671F\u540E\u53EF\u518D\u6B21\u751F\u6210\uFF1B\u672C\u6B21\u590D\u5236\u4E0D\u8868\u793A\u6587\u4EF6\u5DF2\u7ECF\u4FDD\u5B58\u3002" });
        return;
      }
      if (action === "download") {
        if (!((_z = state.capability) == null ? void 0 : _z.flags.export)) throw new Error("\u5F53\u524D\u6784\u5EFA\u5C1A\u672A\u901A\u8FC7\u7ED3\u679C\u9886\u53D6\u80FD\u529B\u9A8C\u8BC1\uFF0C\u8BF7\u4FDD\u7559\u4EFB\u52A1\u540E\u7A0D\u540E\u9886\u53D6\u3002");
        const file = this.data.files.find((f) => f.artifact_id === id), attempt = uuid();
        if (!file) throw new Error("\u6587\u4EF6\u4FE1\u606F\u5DF2\u66F4\u65B0\uFF0C\u8BF7\u5237\u65B0\u3002");
        const observe = async (status) => this.write("export-" + status, "/artifacts/" + id + "/export-attempts", { client_attempt_id: attempt, observed_action: status, receipt_source: "CLIENT", environment: environment(), observed_at: (/* @__PURE__ */ new Date()).toISOString() });
        const link = await this.write("download-link", "/artifacts/" + id + "/download-link", { expected_result_version: state.run.result_version });
        this.localFile = await fetchFile(link.signed_url);
        await observe("FETCHED");
        const bytes = await fileBytes(this.localFile);
        if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error("\u6587\u4EF6\u5B8C\u6574\u6027\u6821\u9A8C\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u9886\u53D6\u3002");
        this.setData({ notice: "\u6587\u4EF6\u5DF2\u4E0B\u8F7D\u5E76\u6821\u9A8C\u3002\u6253\u5F00\u6587\u4EF6\u4E0D\u7B49\u4E8E\u5DF2\u7ECF\u4FDD\u5B58\u5230\u5176\u4ED6\u4F4D\u7F6E\u3002" });
        this.lastDownload = { file, attempt };
        if (file.name.endsWith(".xlsx")) {
          await observe("OPEN_REQUESTED");
          await openFile(this.localFile);
          await observe("OPENED");
        }
        return;
      }
      if (action === "saved-confirmed") {
        if (!this.localFile || !this.lastDownload) throw new Error("\u8BF7\u5148\u9886\u53D6\u6587\u4EF6\u3002");
        const { file, attempt } = this.lastDownload;
        await this.write("export-user-confirmed", "/artifacts/" + file.artifact_id + "/export-attempts", { client_attempt_id: attempt, observed_action: "USER_CONFIRMED", receipt_source: "USER", environment: environment(), observed_at: (/* @__PURE__ */ new Date()).toISOString() });
        this.setData({ notice: "\u5DF2\u8BB0\u5F55\u4F60\u7684\u4FDD\u5B58\u786E\u8BA4\u3002\u7ED3\u679C\u6587\u4EF6\u4ECD\u53EF\u4ECE\u6B64\u4EFB\u52A1\u518D\u6B21\u9886\u53D6\u3002" });
        return;
      }
      if (action === "save-template") {
        if (!this.data.name.trim()) throw new Error("\u8BF7\u586B\u5199\u89C4\u8303\u540D\u79F0\u3002");
        const policy2 = await api("/privacy/policies?environment=" + environment().provider + "_" + environment().os, "GET", null, null, true);
        if (!await confirm("\u4FDD\u5B58\u4E3A\u6211\u7684\u89C4\u8303", "\u4EC5\u4FDD\u5B58\u5B57\u6BB5\u548C\u89C4\u5219\u3002\u8BF7\u786E\u8BA4\u540D\u79F0\u3001\u5B57\u6BB5\u8BF4\u660E\u4E0E\u89C4\u5219\u4E2D\u6CA1\u6709\u672C\u6B21\u5177\u4F53\u4E8B\u5B9E\u6216\u4E2A\u4EBA\u8D44\u6599\u3002", "\u4FDD\u5B58\u89C4\u8303")) return;
        const consent = await this.write("template-consent", "/privacy/consents", { policy_version: policy2.policy_version, scopes: ["SAVE_PRIVATE_TEMPLATE"], action: "GRANT" });
        await this.write("save-template", "/private-templates", { binding_id: state.run.binding_id, name: this.data.name, policy_consent_id: consent.consent_id });
        this.setData({ notice: "\u89C4\u8303\u5DF2\u4FDD\u5B58\uFF0C\u4EC5\u5F53\u524D\u8D26\u53F7\u53EF\u89C1\u3002" });
        return;
      }
      if (action === "delete-template") {
        const t = this.data.templates.find((x) => x.template_id === id);
        if (!await confirm("\u5220\u9664\u79C1\u6709\u89C4\u8303", "\u505C\u6B62\u4EE5\u540E\u590D\u7528\u6B64\u89C4\u8303\u3002\u5DF2\u7ECF\u7ED1\u5B9A\u7684\u5386\u53F2\u4EFB\u52A1\u5FEB\u7167\u7EE7\u7EED\u4FDD\u7559\u3002", "\u5220\u9664\u89C4\u8303")) return;
        await api("/private-templates/" + id + "?expected_template_version=" + t.version, "DELETE", null, this.key("delete-template-" + id));
        this.done("delete-template-" + id);
        await this.refresh();
        return;
      }
      if (action === "consent" || action === "withdraw") {
        const r = await this.write("process-consent", "/privacy/consents", { policy_version: this.data.policy.policy_version, scopes: ["PROCESS_DATA"], action: action === "consent" ? "GRANT" : "WITHDRAW" });
        state.consent = action === "consent" ? r.consent_id : null;
        this.setData({ notice: action === "consent" ? "\u5DF2\u786E\u8BA4\u8D44\u6599\u5904\u7406\u7528\u9014\uFF0C\u8BF7\u8FD4\u56DE\u7EE7\u7EED\u6574\u7406\u3002" : "\u5DF2\u64A4\u56DE\u65B0\u7684\u8D44\u6599\u5904\u7406\u6388\u6743\uFF0C\u8FD0\u884C\u4E2D\u7684\u4EFB\u52A1\u5C06\u505C\u6B62\u5E76\u6E05\u7406\u3002" });
        return;
      }
      if (action === "delete-task" || action === "delete-account") {
        if (action === "delete-task" && !state.task) throw new Error("\u8BF7\u5148\u9009\u62E9\u9700\u8981\u5220\u9664\u7684\u4EFB\u52A1\u3002");
        if (!await confirm(action === "delete-task" ? "\u5220\u9664\u4EFB\u52A1\u8D44\u6599\u4E0E\u7ED3\u679C" : "\u6CE8\u9500\u8D26\u53F7", action === "delete-task" ? "\u7ACB\u5373\u64A4\u9500\u8BBF\u95EE\uFF0C\u5E76\u6E05\u7406\u672C\u4EFB\u52A1\u7684\u539F\u59CB\u8D44\u6599\u3001\u7ED3\u679C\u4E0E\u76F8\u5173\u6458\u5F55\u3002\u6B64\u64CD\u4F5C\u65E0\u6CD5\u6062\u590D\u3002" : "\u505C\u6B62\u5168\u90E8\u4EFB\u52A1\u5E76\u5220\u9664\u8D26\u53F7\u8D44\u6599\u3001\u7ED3\u679C\u548C\u79C1\u6709\u89C4\u8303\u3002\u5FC5\u8981\u652F\u4ED8\u3001\u9000\u6B3E\u548C\u5220\u9664\u51ED\u636E\u6309\u8BF4\u660E\u4FDD\u7559\u3002", "\u786E\u8BA4\u5220\u9664")) return;
        const r = await this.write("delete", "/data-deletion-requests", { resource_scope: { kind: action === "delete-task" ? "TASK_CONTENT" : "ACCOUNT", resource_ids: action === "delete-task" ? [state.task.task_id] : [] }, confirmation: true });
        rememberDeletion(r);
        clearDraft();
        this.setData({ deletion: r, task: null, session: null, records: [], sources: [], fields: [], draft: null, text: "", goal: "", note: "", notice: "\u8BBF\u95EE\u5DF2\u64A4\u9500\uFF0C\u6B63\u5728\u6E05\u7406\u6240\u9009\u8D44\u6599\u3002" });
        return;
      }
      if (action === "deletion-status") {
        if (this.data.deletion) this.setData({ deletion: await api("/data-deletion-requests/" + this.data.deletion.deletion_request_id) });
        return;
      }
      if (action === "retry-deletion") {
        const job = this.data.deletion;
        if (!job || job.status !== "PARTIAL_FAILED") return;
        const result = await businessTransport("/data-deletion-requests/" + job.deletion_request_id + "/retry", "POST", {}, this.key("retry-deletion"));
        this.done("retry-deletion");
        rememberDeletion(result);
        this.setData({ deletion: result });
        return;
      }
      if (action === "cancel") {
        if (!state.run) throw new Error("\u5F53\u524D\u6CA1\u6709\u751F\u4EA7\u4E2D\u7684\u4EFB\u52A1\u3002");
        if (!await confirm("\u505C\u6B62\u6574\u7406", "\u505C\u6B62\u540E\u4F1A\u6E05\u7406\u672C\u6B21\u73AF\u5883\uFF0C\u5DF2\u4FDD\u5B58\u7ED3\u679C\u4FDD\u7559\u3002\u672A\u4EA4\u4ED8\u90E8\u5206\u6309\u539F\u8BA2\u5355\u6838\u5BF9\u9000\u6B3E\u3002", "\u505C\u6B62\u6574\u7406")) return;
        await this.write("cancel", "/runs/" + state.run.run_id + "/cancel", { expected_run_version: state.run.version, reason: "\u7528\u6237\u505C\u6B62\u6574\u7406" });
        await this.refresh();
        return;
      }
      if (action === "refund") {
        if (!state.order) throw new Error("\u8BF7\u9009\u62E9\u539F\u8BA2\u5355\u3002");
        if (!this.data.canRefund || !refundSummaryView(state.order).canRefund) throw new Error("\u8BF7\u5148\u6838\u5BF9\u539F\u8BA2\u5355\u7684\u9000\u6B3E\u8BF7\u6C42\u4E0E\u53EF\u9000\u4F59\u989D\u3002");
        if (!await confirm("\u7533\u8BF7\u539F\u8DEF\u9000\u6B3E", "\u53EF\u9000\u91D1\u989D\u4E0E\u72B6\u6001\u4EE5\u539F\u652F\u4ED8\u5E73\u53F0\u6838\u9A8C\u4E3A\u51C6\u3002\u5904\u7406\u4E2D\u4E0D\u8868\u793A\u5DF2\u7ECF\u5230\u8D26\u3002", "\u7533\u8BF7\u9000\u6B3E")) return;
        await this.write("refund", "/orders/" + state.order.order_id + "/refund-requests", { reason: this.data.note || "\u7528\u6237\u7533\u8BF7\u9000\u6B3E", operation_reference: this.key("refund-reference") });
        await this.refresh();
        return;
      }
      if (action === "support") {
        if (!this.data.note.trim()) throw new Error("\u8BF7\u8BF4\u660E\u9047\u5230\u7684\u95EE\u9898\uFF0C\u8BF7\u52FF\u7C98\u8D34\u652F\u4ED8\u5BC6\u7801\u6216\u5BC6\u94A5\u3002");
        const r = await this.write("support", "/support/tickets", __spreadValues({ category: this.data.category, note: this.data.note, content_access_opt_in: this.data.supportAccess }, state.task ? { task_id: state.task.task_id, expected_task_version: state.task.version } : {}));
        this.setData({ notice: "\u95EE\u9898\u5DF2\u8BB0\u5F55\uFF0C\u7F16\u53F7 " + r.ticket_id, note: "" });
        return;
      }
      if (action === "support-access") {
        this.setData({ supportAccess: !this.data.supportAccess });
        return;
      }
      if (action === "load-more") {
        if (!this.data.nextCursor) return;
        const cursor = encodeURIComponent(this.data.nextCursor);
        let path2, key;
        if (page === "MP13") {
          path2 = "/tasks?limit=20&cursor=" + cursor;
          key = "tasks";
        } else if (page === "MP14") {
          path2 = "/private-templates?limit=20&cursor=" + cursor + (this.data.name ? "&query=" + encodeURIComponent(this.data.name) : "");
          key = "templates";
        } else if (page === "MP15") {
          path2 = "/orders?limit=20&cursor=" + cursor;
          key = "orders";
        } else {
          key = page === "MP09" ? "issues" : "records";
          path2 = "/runs/" + state.run.run_id + "/" + key + "?result_version=" + state.run.result_version + "&limit=20&cursor=" + cursor + (this.data.filter ? "&severity=" + this.data.filter : "");
        }
        const r = await api(path2), items = (_A = r.items) != null ? _A : r[key];
        this.setData({ [key]: [...this.data[key], ...key === "records" ? items.map((x) => recordView(x, state.resultSchema)) : key === "issues" ? reviewIssueRows(items) : items], nextCursor: r.next_cursor });
        return;
      }
      throw new Error("\u6B64\u64CD\u4F5C\u5F53\u524D\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5\u3002");
    }
  };
}
