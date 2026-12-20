import * as Clipboard from "expo-clipboard";
import { Platform } from "react-native";

export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS !== "web") return Clipboard.setStringAsync(text);
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  // On HTTP previews Expo's fallback ignores the browser's copy failure result.
  const field = document.createElement("textarea");
  field.readOnly = true;
  field.value = text;
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
  document.body.appendChild(field);
  try {
    field.select();
    field.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } finally {
    field.remove();
  }
}
