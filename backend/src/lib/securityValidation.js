const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const IMPORT_LIMITS = {
  maxBytes: 1024 * 1024, // 1 MB
  maxRows: 500,
  maxColumns: 25,
  allowedExtensions: new Set([".csv", ".xlsx"]),
};

class ImportValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "ImportValidationError";
    this.status = status;
  }
}

/**
 * Validates URLs on the backend. Allows only HTTPS URLs (and optionally safe
 * single-slash local static asset paths like `/diagram.png`). Rejects
 * `javascript:`, `data:`, `file:`, `http:`, protocol-relative `//`, and
 * malformed strings.
 */
function validateSafeUrl(
  raw,
  { fieldName = "URL", allowRelativePath = false, maxLength = 500 } = {}
) {
  if (raw === undefined) {
    return { omitted: true, value: undefined };
  }
  if (raw === null) {
    return { omitted: false, value: null };
  }
  if (typeof raw !== "string") {
    return { error: `${fieldName} must be a valid string.` };
  }

  const trimmed = raw.trim();
  if (trimmed === "") {
    return { omitted: false, value: null };
  }

  if (trimmed.length > maxLength) {
    return { error: `${fieldName} must not exceed ${maxLength} characters.` };
  }

  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return { error: `${fieldName} contains invalid control characters.` };
  }

  // Allow safe relative static image path (single leading '/', never '//')
  if (allowRelativePath && trimmed.startsWith("/")) {
    if (
      trimmed.startsWith("//") ||
      trimmed.includes("..") ||
      trimmed.includes(":") ||
      !/^\/[A-Za-z0-9._\-\/]+$/.test(trimmed)
    ) {
      return {
        error: `${fieldName} must be a valid HTTPS URL or safe static asset path.`,
      };
    }
    return { omitted: false, value: trimmed };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      error: `${fieldName} must be a valid HTTPS URL.`,
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      error: `${fieldName} must use HTTPS (unsafe URL schemes are rejected).`,
    };
  }

  if (parsed.username || parsed.password || !parsed.hostname) {
    return {
      error: `${fieldName} contains invalid URL authority information.`,
    };
  }

  return { omitted: false, value: trimmed };
}

/**
 * Neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR)
 * while preserving pure signed numeric literals like `-1` in CSV fields.
 */
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  const raw = String(value);
  const trimmedStart = raw.replace(/^ +/, "");
  const isPureNumeric = /^-?\d+(\.\d+)?$/.test(trimmedStart);

  let safe = raw;
  if (!isPureNumeric && /^[=+\-@\t\r]/.test(trimmedStart)) {
    safe = `'${raw}`;
  }

  return `"${safe.replace(/"/g, '""')}"`;
}

function formatCsvRow(values) {
  return values.map((v) => sanitizeCsvCell(v)).join(",");
}

function parseSafeCsvText(csvText) {
  if (typeof csvText !== "string") {
    throw new ImportValidationError("CSV payload must be plain text.");
  }
  if (Buffer.byteLength(csvText, "utf8") > IMPORT_LIMITS.maxBytes) {
    throw new ImportValidationError(
      `CSV payload exceeds maximum size of ${Math.round(IMPORT_LIMITS.maxBytes / (1024 * 1024))} MB.`,
      413
    );
  }
  if (csvText.includes("\u0000")) {
    throw new ImportValidationError("Uploaded CSV contains invalid binary NUL bytes.");
  }

  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  const text = csvText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
        if (row.length > IMPORT_LIMITS.maxColumns) {
          throw new ImportValidationError(
            `CSV exceeds maximum limit of ${IMPORT_LIMITS.maxColumns} columns.`
          );
        }
      } else if (ch === "\n") {
        row.push(field.trim());
        if (row.length > IMPORT_LIMITS.maxColumns) {
          throw new ImportValidationError(
            `CSV exceeds maximum limit of ${IMPORT_LIMITS.maxColumns} columns.`
          );
        }
        if (row.some((c) => c !== "")) {
          rows.push(row);
          if (rows.length - 1 > IMPORT_LIMITS.maxRows) {
            throw new ImportValidationError(
              `Import exceeds maximum limit of ${IMPORT_LIMITS.maxRows} rows per upload.`
            );
          }
        }
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }

  if (inQuotes) {
    throw new ImportValidationError("Malformed CSV: unterminated quoted field.");
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.length > IMPORT_LIMITS.maxColumns) {
      throw new ImportValidationError(
        `CSV exceeds maximum limit of ${IMPORT_LIMITS.maxColumns} columns.`
      );
    }
    if (row.some((c) => c !== "")) {
      rows.push(row);
    }
  }

  if (rows.length < 2) return [];
  if (rows.length - 1 > IMPORT_LIMITS.maxRows) {
    throw new ImportValidationError(
      `Import exceeds maximum limit of ${IMPORT_LIMITS.maxRows} rows per upload.`
    );
  }

  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (!h || FORBIDDEN_KEYS.has(h)) return;
      obj[h] = cols[idx] !== undefined ? cols[idx] : "";
    });
    return obj;
  });
}

function validateImportRowsPayload({ csvText, rows, fileName }) {
  if (fileName !== undefined && fileName !== null && String(fileName).trim() !== "") {
    const lowerName = String(fileName).trim().toLowerCase();
    const dotIdx = lowerName.lastIndexOf(".");
    const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";
    if (!IMPORT_LIMITS.allowedExtensions.has(ext)) {
      throw new ImportValidationError(
        "Unsupported file extension. Only .csv and .xlsx files are permitted."
      );
    }
  }

  if (rows !== undefined) {
    if (!Array.isArray(rows)) {
      throw new ImportValidationError("Uploaded rows payload must be a JSON array.");
    }
    if (rows.length > IMPORT_LIMITS.maxRows) {
      throw new ImportValidationError(
        `Import exceeds maximum limit of ${IMPORT_LIMITS.maxRows} rows per upload.`
      );
    }

    const sanitizedRows = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || typeof r !== "object" || Array.isArray(r)) {
        throw new ImportValidationError(`Row ${i + 2} is malformed.`);
      }
      const keys = Object.keys(r);
      if (keys.length > IMPORT_LIMITS.maxColumns) {
        throw new ImportValidationError(
          `Row ${i + 2} exceeds maximum limit of ${IMPORT_LIMITS.maxColumns} columns.`
        );
      }
      const clean = {};
      for (const k of keys) {
        if (FORBIDDEN_KEYS.has(k)) continue;
        const val = r[k];
        if (val !== null && val !== undefined && typeof val === "object") {
          throw new ImportValidationError(
            `Row ${i + 2} column "${k}" contains unsupported nested object data.`
          );
        }
        const strVal = val === null || val === undefined ? "" : String(val);
        if (strVal.includes("\u0000")) {
          throw new ImportValidationError(`Row ${i + 2} contains invalid binary NUL bytes.`);
        }
        clean[k] = strVal;
      }
      sanitizedRows.push(clean);
    }
    return sanitizedRows;
  }

  if (typeof csvText === "string") {
    return parseSafeCsvText(csvText);
  }

  return [];
}

module.exports = {
  IMPORT_LIMITS,
  ImportValidationError,
  validateSafeUrl,
  sanitizeCsvCell,
  formatCsvRow,
  parseSafeCsvText,
  validateImportRowsPayload,
};
