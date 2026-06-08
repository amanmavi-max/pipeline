const state = {
  serviceBooking: null,
  callChat: null,
  astrologer: null,
  incentives: [],
  aiRepeats: [],
  aiRows: [],
};

const els = {
  serviceBookingFile: document.getElementById("serviceBookingFile"),
  callChatFile: document.getElementById("callChatFile"),
  astrologerFile: document.getElementById("astrologerFile"),
  serviceBookingStatus: document.getElementById("serviceBookingStatus"),
  callChatStatus: document.getElementById("callChatStatus"),
  astrologerStatus: document.getElementById("astrologerStatus"),
  targetMonth: document.getElementById("targetMonth"),
  incentiveRate: document.getElementById("incentiveRate"),
  incentiveBase: document.getElementById("incentiveBase"),
  runPipelineBtn: document.getElementById("runPipelineBtn"),
  runStatus: document.getElementById("runStatus"),
  incentiveRows: document.getElementById("incentiveRows"),
  totalIncentive: document.getElementById("totalIncentive"),
  aiRows: document.getElementById("aiRows"),
  aiRepeatRows: document.getElementById("aiRepeatRows"),
  incentivesTable: document.getElementById("incentivesTable"),
  aiRepeatsTable: document.getElementById("aiRepeatsTable"),
  downloadIncentivesBtn: document.getElementById("downloadIncentivesBtn"),
  downloadAiRepeatsBtn: document.getElementById("downloadAiRepeatsBtn"),
};

function firstExistingCol(rows, candidates) {
  if (!rows || rows.length === 0) return null;
  const map = new Map(Object.keys(rows[0]).map((col) => [col.trim().toLowerCase(), col]));
  for (const candidate of candidates) {
    const found = map.get(candidate.trim().toLowerCase());
    if (found) return found;
  }
  return null;
}

function normalizeMobile(value) {
  if (value === null || value === undefined) return "";
  let digits = String(value).replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length > 10) digits = digits.slice(-10);
  return digits;
}

function extractNumber(value) {
  if (value === null || value === undefined) return null;
  const match = String(value).match(/\d+/);
  return match ? Number(match[0]) : null;
}

function normText(value) {
  return String(value ?? "").trim();
}

function parseDateTime(value, dayFirst = false) {
  if (value === null || value === undefined || value === "") return null;

  let text = String(value).trim();
  text = text.replace(/(\d+)\.(\d+)/g, "$1:$2");

  const native = new Date(text);
  if (!Number.isNaN(native.getTime())) return native;

  const match = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (!match) return null;

  const a = Number(match[1]);
  const b = Number(match[2]);
  const year = Number(match[3]);
  const hour = Number(match[4] || 0);
  const minute = Number(match[5] || 0);
  const second = Number(match[6] || 0);

  const day = dayFirst ? a : b;
  const month = dayFirst ? b : a;

  const parsed = new Date(year, month - 1, day, hour, minute, second);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateTime(date) {
  if (!(date instanceof Date)) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function monthKey(date) {
  if (!(date instanceof Date)) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function loadCsv(file, statusEl, targetKey) {
  statusEl.textContent = "Loading...";
  statusEl.parentElement.classList.remove("loaded");

  Papa.parse(file, {
    header: true,
    skipEmptyLines: true,
    worker: true,
    complete: (result) => {
      state[targetKey] = result.data;
      statusEl.textContent = `${result.data.length.toLocaleString()} rows`;
      statusEl.parentElement.classList.add("loaded");
    },
    error: (error) => {
      statusEl.textContent = error.message;
    },
  });
}

function buildAstrologerLookup(astrologerRows) {
  const idCol = firstExistingCol(astrologerRows, ["id", "astro_id", "astrologer_id"]);
  const uniqueCol = firstExistingCol(astrologerRows, ["unique_id", "Unique ID"]);
  const nameCol = firstExistingCol(astrologerRows, ["name", "NAME"]);
  const payoutCol = firstExistingCol(astrologerRows, ["payout_rate", "Payout Rate"]);

  if (!idCol && !uniqueCol) {
    throw new Error("astrologer.csv must have id, astro_id, astrologer_id, unique_id, or Unique ID.");
  }

  const lookup = new Map();
  for (const row of astrologerRows) {
    const astroId = extractNumber(idCol ? row[idCol] : row[uniqueCol]);
    if (!astroId || lookup.has(astroId)) continue;
    lookup.set(astroId, {
      astroId,
      name: nameCol ? normText(row[nameCol]) : "",
      uniqueId: uniqueCol ? normText(row[uniqueCol]) : "",
      payoutRate: payoutCol ? toNumber(row[payoutCol]) : 0,
    });
  }
  return lookup;
}

function prepareServiceBooking(rows) {
  const typeCol = firstExistingCol(rows, ["type", "main_service_type", "service_type"]);
  const statusCol = firstExistingCol(rows, ["payment_status"]);
  const updatedCol = firstExistingCol(rows, ["updated_at", "main_timestamp"]);
  const createdCol = firstExistingCol(rows, ["created_at", "main_created_at"]);
  const mobileCol = firstExistingCol(rows, ["number", "mobile", "main_mobile", "Number"]);
  const nameCol = firstExistingCol(rows, ["name", "main_name", "Customer Name"]);
  const orderCol = firstExistingCol(rows, ["orderid", "order_id", "main_orderid", "Transaction ID"]);
  const astroCol = firstExistingCol(rows, ["astroid", "astro_id", "astrologer_id", "main_astrologer_id"]);
  const isAskAiCol = firstExistingCol(rows, ["is_ask_ai"]);

  const missing = [];
  if (!typeCol) missing.push("type");
  if (!statusCol) missing.push("payment_status");
  if (!mobileCol) missing.push("number/mobile");
  if (!astroCol) missing.push("astroid/astro_id");
  if (!updatedCol && !createdCol) missing.push("updated_at/created_at");
  if (missing.length) throw new Error(`service_booking.csv missing: ${missing.join(", ")}`);

  return rows.map((row) => {
    const typeNorm = normText(row[typeCol]).toUpperCase();
    const updated = updatedCol ? parseDateTime(row[updatedCol], true) : null;
    const created = createdCol ? parseDateTime(row[createdCol], false) : null;
    const isAskAi = isAskAiCol ? toNumber(row[isAskAiCol]) === 1 : false;
    return {
      raw: row,
      typeNorm,
      statusNorm: normText(row[statusCol]).toLowerCase(),
      mobile: normalizeMobile(row[mobileCol]),
      customerName: nameCol ? normText(row[nameCol]) : "",
      orderId: orderCol ? normText(row[orderCol]) : "",
      astroId: extractNumber(row[astroCol]),
      isAskAi,
      askaqTime: updated || created,
      historyTime: created || updated,
      eventTime: typeNorm === "ASKAQ" ? updated || created : created || updated,
    };
  });
}

function prepareCallChat(rows) {
  const createdCol = firstExistingCol(rows, ["created_at"]);
  const mobileCol = firstExistingCol(rows, ["mobile", "number", "Number"]);
  const astroCol = firstExistingCol(rows, ["astro_id", "astrologer_id", "astroid"]);
  const typeCol = firstExistingCol(rows, ["call_type", "type"]);
  const channelCol = firstExistingCol(rows, ["channel_id"]);
  const billSecCol = firstExistingCol(rows, ["bill_sec"]);
  const totalDurationCol = firstExistingCol(rows, ["total_duration"]);
  const callDurationCol = firstExistingCol(rows, ["call_duracation", "call_duration"]);
  const websiteRateCol = firstExistingCol(rows, ["website_rate", "astrologer_rate"]);
  const payoutRateCol = firstExistingCol(rows, ["payout_rate"]);
  const nameCol = firstExistingCol(rows, ["name", "Astrologer"]);

  const missing = [];
  if (!createdCol) missing.push("created_at");
  if (!mobileCol) missing.push("mobile");
  if (!astroCol) missing.push("astro_id");
  if (missing.length) throw new Error(`call_chat_success_data.csv missing: ${missing.join(", ")}`);

  return rows
    .map((row) => {
      let duration = 0;
      if (billSecCol) duration = toNumber(row[billSecCol]) / 60;
      else if (totalDurationCol) duration = toNumber(row[totalDurationCol]);
      else if (callDurationCol) duration = toNumber(row[callDurationCol]);

      return {
        mobile: normalizeMobile(row[mobileCol]),
        followupTime: parseDateTime(row[createdCol], false),
        followupType: typeCol ? normText(row[typeCol]) : "",
        channelId: channelCol ? normText(row[channelCol]) : "",
        astroId: extractNumber(row[astroCol]),
        astrologerName: nameCol ? normText(row[nameCol]) : "",
        duration: Math.round(duration * 100) / 100,
        websiteRate: websiteRateCol ? toNumber(row[websiteRateCol]) : 0,
        payoutRate: payoutRateCol ? toNumber(row[payoutRateCol]) : 0,
      };
    })
    .filter((row) => row.mobile && row.followupTime && row.astroId >= 10);
}

function latestPriorEvent(events, date) {
  let best = null;
  for (const event of events) {
    if (event.time < date && (!best || event.time > best.time)) best = event;
  }
  return best;
}

function processIncentives(serviceRows, callChatRows, astrologerLookup, settings) {
  const successful = serviceRows.filter((row) => row.statusNorm === "success" && row.mobile && row.historyTime);

  const firstByMobile = new Map();
  for (const row of [...successful].sort((a, b) => a.historyTime - b.historyTime)) {
    if (!firstByMobile.has(row.mobile)) firstByMobile.set(row.mobile, row);
  }

  const askaqByMobile = new Map();
  for (const row of serviceRows) {
    if (row.typeNorm !== "ASKAQ" || row.statusNorm !== "success" || !row.mobile || !row.askaqTime) continue;
    if (!row.astroId || row.astroId < 10) continue;

    const first = firstByMobile.get(row.mobile);
    if (!first || first.typeNorm !== "ASKAQ") continue;

    const astro = astrologerLookup.get(row.astroId) || {};
    const event = {
      time: row.askaqTime,
      orderId: row.orderId,
      customerName: row.customerName,
      astroId: row.astroId,
      astrologer: astro.name || "",
      uniqueId: astro.uniqueId || "",
    };

    if (!askaqByMobile.has(row.mobile)) askaqByMobile.set(row.mobile, []);
    askaqByMobile.get(row.mobile).push(event);
  }

  for (const events of askaqByMobile.values()) {
    events.sort((a, b) => a.time - b.time);
  }

  const rows = [];
  for (const cc of callChatRows) {
    if (settings.targetMonth && monthKey(cc.followupTime) !== settings.targetMonth) continue;

    const priorAskaq = latestPriorEvent(askaqByMobile.get(cc.mobile) || [], cc.followupTime);
    if (!priorAskaq) continue;

    const baseAmount = settings.incentiveBase === "payout"
      ? cc.duration * cc.payoutRate
      : cc.duration * cc.websiteRate;

    rows.push({
      "Customer Name": priorAskaq.customerName,
      "Mobile": cc.mobile,
      "ASKAQ DateTime": formatDateTime(priorAskaq.time),
      "ASKAQ Transaction ID": priorAskaq.orderId,
      "ASKAQ Astrologer": priorAskaq.astrologer,
      "ASKAQ Unique ID": priorAskaq.uniqueId,
      "Follow-up DateTime": formatDateTime(cc.followupTime),
      "Follow-up Type": cc.followupType,
      "Follow-up Channel ID": cc.channelId,
      "Follow-up Astrologer": cc.astrologerName || (astrologerLookup.get(cc.astroId) || {}).name || "",
      "Follow-up Astro ID": cc.astroId,
      "Relationship": priorAskaq.astroId === cc.astroId ? "same_astrologer" : "other_astrologer",
      "Duration Minutes": cc.duration.toFixed(2),
      "Website Rate": cc.websiteRate.toFixed(2),
      "Payout Rate": cc.payoutRate.toFixed(2),
      "Incentive Base": settings.incentiveBase,
      "Incentive Base Amount": baseAmount.toFixed(2),
      "Incentive Rate": settings.incentiveRate,
      "Incentive Amount": (baseAmount * settings.incentiveRate).toFixed(2),
    });
  }

  return rows;
}

function processAiRepeats(serviceRows, callChatRows, astrologerLookup, targetMonth) {
  const aiByMobile = new Map();
  const aiRows = [];

  for (const row of serviceRows) {
    const isAiAskaq = row.typeNorm === "ASKAQ" && row.statusNorm === "success" && row.mobile && row.askaqTime && (row.astroId === 0 || row.isAskAi);
    if (!isAiAskaq) continue;
    if (targetMonth && monthKey(row.askaqTime) !== targetMonth) continue;

    const event = {
      time: row.askaqTime,
      mobile: row.mobile,
      orderId: row.orderId,
      customerName: row.customerName,
    };
    aiRows.push(event);
    if (!aiByMobile.has(row.mobile)) aiByMobile.set(row.mobile, []);
    aiByMobile.get(row.mobile).push(event);
  }

  for (const events of aiByMobile.values()) {
    events.sort((a, b) => a.time - b.time);
  }

  const repeatEvents = [];

  for (const row of serviceRows) {
    if (row.statusNorm !== "success" || !row.mobile || !row.eventTime) continue;

    const isAiAskaq = row.typeNorm === "ASKAQ" && (row.astroId === 0 || row.isAskAi);
    let category = "repeat_other_service";
    if (row.typeNorm === "ASKAQ" && isAiAskaq) category = "repeat_ai_askaq";
    else if (row.typeNorm === "ASKAQ") category = "repeat_astrologer_askaq";

    repeatEvents.push({
      mobile: row.mobile,
      time: row.eventTime,
      category,
      type: row.typeNorm,
      transactionId: row.orderId,
      astroId: row.astroId,
      source: "service_booking",
    });
  }

  for (const cc of callChatRows) {
    repeatEvents.push({
      mobile: cc.mobile,
      time: cc.followupTime,
      category: "repeat_call_chat",
      type: cc.followupType,
      transactionId: cc.channelId,
      astroId: cc.astroId,
      source: "call_chat_success_data",
    });
  }

  const rows = [];
  for (const repeat of repeatEvents) {
    const priorAi = latestPriorEvent(aiByMobile.get(repeat.mobile) || [], repeat.time);
    if (!priorAi) continue;
    if (repeat.transactionId && repeat.transactionId === priorAi.orderId) continue;

    const astro = astrologerLookup.get(repeat.astroId) || {};
    rows.push({
      "Customer Name": priorAi.customerName,
      "Mobile": repeat.mobile,
      "AI ASKAQ DateTime": formatDateTime(priorAi.time),
      "AI ASKAQ Transaction ID": priorAi.orderId,
      "Repeat DateTime": formatDateTime(repeat.time),
      "Repeat Category": repeat.category,
      "Repeat Type": repeat.type,
      "Repeat Transaction ID": repeat.transactionId,
      "Repeat Astro ID": repeat.astroId ?? "",
      "Repeat Astrologer": astro.name || "",
      "Repeat Unique ID": astro.uniqueId || "",
      "Repeat Source": repeat.source,
    });
  }

  rows.sort((a, b) => a["Repeat DateTime"].localeCompare(b["Repeat DateTime"]));
  return { aiRows, rows };
}

function renderTable(table, rows, limit = 250) {
  table.innerHTML = "";
  if (!rows.length) {
    table.innerHTML = "<tbody><tr><td>No rows yet.</td></tr></tbody>";
    return;
  }

  const columns = Object.keys(rows[0]);
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const col of columns) {
    const th = document.createElement("th");
    th.textContent = col;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const row of rows.slice(0, limit)) {
    const tr = document.createElement("tr");
    for (const col of columns) {
      const td = document.createElement("td");
      td.textContent = row[col] ?? "";
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function downloadCsv(filename, rows) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]);
  const csv = [
    columns.map(csvEscape).join(","),
    ...rows.map((row) => columns.map((col) => csvEscape(row[col])).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function runPipeline() {
  try {
    if (!state.serviceBooking || !state.callChat || !state.astrologer) {
      throw new Error("Upload service_booking, call_chat_success_data, and astrologer CSVs first.");
    }

    const serviceRows = prepareServiceBooking(state.serviceBooking);
    const callChatRows = prepareCallChat(state.callChat);
    const astrologerLookup = buildAstrologerLookup(state.astrologer);

    const settings = {
      targetMonth: els.targetMonth.value,
      incentiveRate: toNumber(els.incentiveRate.value, 0),
      incentiveBase: els.incentiveBase.value,
    };

    state.incentives = processIncentives(serviceRows, callChatRows, astrologerLookup, settings);
    const aiResult = processAiRepeats(serviceRows, callChatRows, astrologerLookup, settings.targetMonth);
    state.aiRows = aiResult.aiRows;
    state.aiRepeats = aiResult.rows;

    const total = state.incentives.reduce((sum, row) => sum + toNumber(row["Incentive Amount"]), 0);

    els.incentiveRows.textContent = state.incentives.length.toLocaleString();
    els.totalIncentive.textContent = total.toFixed(2);
    els.aiRows.textContent = state.aiRows.length.toLocaleString();
    els.aiRepeatRows.textContent = state.aiRepeats.length.toLocaleString();
    els.runStatus.textContent = "Pipeline finished. Tables show the first 250 rows for preview.";

    renderTable(els.incentivesTable, state.incentives);
    renderTable(els.aiRepeatsTable, state.aiRepeats);
  } catch (error) {
    els.runStatus.textContent = error.message;
  }
}

els.serviceBookingFile.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) loadCsv(file, els.serviceBookingStatus, "serviceBooking");
});

els.callChatFile.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) loadCsv(file, els.callChatStatus, "callChat");
});

els.astrologerFile.addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) loadCsv(file, els.astrologerStatus, "astrologer");
});

els.runPipelineBtn.addEventListener("click", runPipeline);

els.downloadIncentivesBtn.addEventListener("click", () => {
  downloadCsv("askaq_followup_incentives.csv", state.incentives);
});

els.downloadAiRepeatsBtn.addEventListener("click", () => {
  downloadCsv("ai_askaq_repeat_report.csv", state.aiRepeats);
});

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.remove("active"));
    document.querySelectorAll(".table-wrap").forEach((wrap) => wrap.classList.remove("active"));
    button.classList.add("active");

    const target = button.dataset.tab === "incentives"
      ? "incentivesTableWrap"
      : "aiRepeatsTableWrap";
    document.getElementById(target).classList.add("active");
  });
});

renderTable(els.incentivesTable, []);
renderTable(els.aiRepeatsTable, []);
