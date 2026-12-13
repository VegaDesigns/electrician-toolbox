"use strict";

// Temporary Metro-only adapter for query-string 7 (GHSA-qr28-fpjm-wq7f).
// Decode valid UTF-8 once. For a malformed component, decode only intact
// characters and leave invalid escapes literal. Each match covers at most
// one UTF-8 scalar (four bytes), so recovery never rescans the whole string.
const encodedCharacter = /%(?:[0-7][\da-f]|(?:c[2-9a-f]|d[\da-f])%[89ab][\da-f]|e[\da-f](?:%[89ab][\da-f]){2}|f[0-4](?:%[89ab][\da-f]){3})/gi;

module.exports = function decodeQueryComponent(component) {
  if (typeof component !== "string") throw new TypeError("Expected a query string component.");
  const normalized = component.replace(/\+/g, " ");
  try {
    return decodeURIComponent(normalized);
  } catch {
    return normalized.replace(encodedCharacter, encoded => {
      try { return decodeURIComponent(encoded); }
      catch { return encoded; }
    });
  }
};
