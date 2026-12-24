import {
  makeReadyForImport,
  readExportValue,
  readStoredValue,
} from "../encryptionEngine/encryptionEngine";
import { logAllDebugMessages, logError } from "../logger/loggerFeatureFlags";
import SecurityLevel from "../../enums/SecurityLevel.enum";
import { ignoredKeys, SECURITY_LEVEL_ENTRY } from "../../config/toIgnoreKeys";

// Files from before the level entry only tell Low apart from Medium/High
export type FileSecurityLevel = SecurityLevel | "MediumOrHigh";

export interface ImportList {
  key: string;
  value: string; // as written in the file
  content: string; // below the outer layer of the file
}

export interface ExportContent {
  level: FileSecurityLevel | null; // null: old file without any list
  fromOldVersion: boolean;
  lists: ImportList[];
}

const SEPARATOR = "*_*_*";
const ENCRYPTED_PREFIX = "U2FsdGVkX1"; // "Salted__" in base64
const PROTECTED_LIST = /^[A-Za-z0-9+/=]+::[0-9a-f]+::[0-9a-f]+$/; // data::iv::salt

const isPlainList = (text: string): boolean => {
  try {
    const data = JSON.parse(text);
    return "title" in data && "content" in data;
  } catch (e) {
    return false; // not JSON, so no list: the usual case for protected entries
  }
};

export const isSecurityLevel = (level: unknown): level is SecurityLevel =>
  Object.values(SecurityLevel).includes(level as SecurityLevel);

// Anything that is not Low or Medium behaves like High
export const currentSecurityLevel = (): SecurityLevel => {
  const level = localStorage.getItem("securityLevel");
  return isSecurityLevel(level) ? level : SecurityLevel.High;
};

// Reads and checks a whole export file without writing anything, null if it is none
export const readExportContent = (text: string): ExportContent | null => {
  // every entry is "key*_*_* value*_*_*", so an intact file ends with an empty part
  const parts = text.trim().split(SEPARATOR);
  if (parts.length < 3 || parts.length % 2 === 0 || parts[parts.length - 1] !== "") {
    return null;
  }

  const entries: ImportList[] = [];
  for (let i = 0; i < parts.length - 1; i += 2) {
    const key = parts[i].trim();
    const value = parts[i + 1].trim();
    if (!key || (value && !value.startsWith(ENCRYPTED_PREFIX))) {
      return null;
    }
    entries.push({ key, value, content: value ? readExportValue(value) : "" });
  }

  const contentOf = (name: string) =>
    entries.find((entry) => entry.key === name)?.content;
  const levelEntry = contentOf(SECURITY_LEVEL_ENTRY);
  // Old versions export their settings. One may also pass on a level entry it
  // imported earlier, which says nothing about its own lists.
  const hasSettings = entries.some(
    (entry) =>
      entry.key !== SECURITY_LEVEL_ENTRY && ignoredKeys.includes(entry.key)
  );
  const fromOldVersion = hasSettings || !isSecurityLevel(levelEntry);

  const candidates = entries.filter(
    (entry) =>
      !ignoredKeys.includes(entry.key) &&
      (PROTECTED_LIST.test(entry.content) || isPlainList(entry.content))
  );

  let level: FileSecurityLevel | null = levelEntry as SecurityLevel;
  if (fromOldVersion) {
    const isLow =
      contentOf("securityLevel") === SecurityLevel.Low ||
      (candidates.length > 0 &&
        candidates.every((entry) => isPlainList(entry.content)));
    if (isLow) {
      level = SecurityLevel.Low;
    } else {
      level = candidates.length > 0 ? "MediumOrHigh" : null;
    }
  }

  const lists = candidates.filter(
    (entry) => isPlainList(entry.content) === (level === SecurityLevel.Low)
  );
  return { level, fromOldVersion, lists };
};

const SAME_KEY_DERIVATION = new Set([SecurityLevel.High, SecurityLevel.Highest]);

export const fitsSecurityLevel = (
  fileLevel: FileSecurityLevel,
  level: SecurityLevel
): boolean => {
  if (fileLevel === "MediumOrHigh") {
    return level !== SecurityLevel.Low;
  }
  if (SAME_KEY_DERIVATION.has(fileLevel)) {
    return SAME_KEY_DERIVATION.has(level);
  }
  return fileLevel === level;
};

const unusedKey = (): string => {
  let key = Date.now();
  while (localStorage.getItem(key.toString()) !== null) {
    key++;
  }
  return key.toString();
};

//needed for handleExportAllClick
export const generateFileName = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = (now.getMonth() + 1).toString().padStart(2, "0");
  const day = now.getDate().toString().padStart(2, "0");
  const hours = now.getHours().toString().padStart(2, "0");
  const minutes = now.getMinutes().toString().padStart(2, "0");
  const seconds = now.getSeconds().toString().padStart(2, "0");

  return `notes-${year}${month}${day}-${hours}${minutes}${seconds}.txt`;
};

export const downloadFile = (base64Data: string, fileName: string) => {
  const blob = new Blob([base64Data], { type: "text/plain" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
};

//needed for handleFileChangeTranslation
// Writes the lists of a checked file. With keepExisting no stored list is
// overwritten: a different one under the same name is added as a copy.
export const processFileContent = async (
  lists: ImportList[],
  keepExisting: boolean
) => {
  // prepare everything first, a rejected entry then leaves the storage untouched
  const prepared: (ImportList & { stored: string })[] = [];
  for (const list of lists) {
    prepared.push({ ...list, stored: await makeReadyForImport(list.value) });
  }

  const present = new Set<string>();
  if (keepExisting) {
    for (const key of Object.keys(localStorage)) {
      if (!ignoredKeys.includes(key)) {
        present.add(await readStoredValue(localStorage.getItem(key) ?? ""));
      }
    }
  }

  for (const { key, content, stored } of prepared) {
    if (keepExisting && present.has(content)) continue;
    const target =
      keepExisting && localStorage.getItem(key) !== null ? unusedKey() : key;
    logAllDebugMessages("FileHandlerHelper::processFileContent::Import:" + target + "__INHALT__" + stored);
    localStorage.setItem(target, stored);
    present.add(content);
  }
};

export const readFileContent = (file: File): Promise<string | null> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      const text = event.target?.result;
      resolve(text as string);
    };

    reader.onerror = (event) => {
      const error = event.target?.error instanceof Error ? event.target.error : new Error("Error while reading the file.");
      logError("fileHandlerHelper::readFileContent: Error while reading the file", error);
      reject(error);
    };

    reader.readAsText(file);
  });
};
