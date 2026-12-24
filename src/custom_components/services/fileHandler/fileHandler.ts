import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { logError } from "../logger/loggerFeatureFlags";
import {
  makeExportValue,
  makeReadyForExport,
} from "../encryptionEngine/encryptionEngine";
import {
  downloadFile,
  generateFileName,
  readFileContent,
  processFileContent,
  readExportContent,
  fitsSecurityLevel,
  currentSecurityLevel,
  isSecurityLevel,
  FileSecurityLevel,
} from "./fileHandlerHelper";
import SecurityLevel from "../../enums/SecurityLevel.enum";
import { ignoredKeys, SECURITY_LEVEL_ENTRY } from "../../config/toIgnoreKeys";

// Lists only, settings stay on the device
export const buildExportContent = async (): Promise<string> => {
  let notes = "";
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key !== null && !ignoredKeys.includes(key)) {
      const item = localStorage.getItem(key);
      if (item !== null) {
        const value = await makeReadyForExport(item);
        notes += ` ${key}*_*_* ${value}*_*_*`;
      }
    }
  }
  // without a stored level the file does not claim one
  const level = localStorage.getItem("securityLevel");
  if (!isSecurityLevel(level)) return notes;
  // last, so that older versions have stored all lists before they reach it
  return `${notes} ${SECURITY_LEVEL_ENTRY}*_*_* ${makeExportValue(level)}*_*_*`;
};

// the names used when the level was chosen
const levelName = (level: FileSecurityLevel, t: (key: string) => string) => {
  const medium = t("welcomeScreen4_Option2");
  const high = t("welcomeScreen4_Option3");
  if (level === SecurityLevel.Low) return t("welcomeScreen4_Option1");
  if (level === SecurityLevel.Medium) return medium;
  return level === "MediumOrHigh" ? `${medium}\n${high}` : high;
};

export const handleExportAllClick = async () => {
  const notes = await buildExportContent();

  try {
    const fileName = generateFileName();
    const base64Data = btoa(notes);

    await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Documents,
    });

    try {
      const uriResult = await Filesystem.getUri({
        directory: Directory.Documents,
        path: fileName,
      });

      await Share.share({
        url: uriResult.uri,
      });
    } catch (shareError) {
      downloadFile(notes, fileName);
    }
  } catch (e) {
    logError("fileHandler::handleExportAllClick: Error during export or sharing", e);
  }
};

// Checks the whole file first, nothing is written if it does not fit
const importContent = async (content: string, t: (key: string) => string) => {
  const exported = readExportContent(content);
  if (!exported) {
    alert(t("settings_Dialog_ImportInvalidFile"));
    return;
  }
  const { level, lists, fromOldVersion } = exported;
  if (level && !fitsSecurityLevel(level, currentSecurityLevel())) {
    // "delete all notes" removes the level too, until the app is set up again
    const message = localStorage.getItem("securityLevel")
      ? "settings_Dialog_ImportWrongLevel"
      : "settings_Dialog_ImportNoLevel";
    alert(`${t(message)}\n${levelName(level, t)}`);
    return;
  }
  if (fromOldVersion && lists.length > 0 && !window.confirm(t("settings_Dialog_ImportOldFile"))) {
    return;
  }
  await processFileContent(lists, fromOldVersion);
  alert(t("settings_Dialog_ImportSuccessful"));
};

export const handleFileChangeTranslation = async (
  event: React.ChangeEvent<HTMLInputElement>,
  t: (key: string) => string
) => {
  const file = event.target.files ? event.target.files[0] : null;

  if (!file || file.type !== "text/plain") {
    alert(t("settings_Dialog_ImportWrongFiletype"));
    return;
  }

  if (localStorage.getItem("securityLevel") === SecurityLevel.Low) {
    if (!window.confirm(t("settings_Dialog_ImportNoPass")) || !file) return;

  } else if (localStorage.getItem("justOnePassword") === "true") {
    if (!window.confirm(t("settings_Dialog_ImportJustOne")) || !file) return;

  } else if (!window.confirm(t("settings_Dialog_Import")) || !file) {
    return;
  }
  

  try {
    const fileContent = await readFileContent(file);
    if (!fileContent) return;

    await importContent(fileContent, t);
  } catch (error) {
    logError("fileHandler::handleFileChangeTranslation: Error processing file", error);
  }
};
