// Export and import with the real encryption, only the device id is replaced
import { buildExportContent, handleFileChangeTranslation } from "./fileHandler";
import {
  encrypt,
  makeReadyForExport,
  readExportValue,
  decryptFromStorage,
  getDeviceIdHash,
  makeReadyForImport,
  makeExportValue,
} from "../encryptionEngine/encryptionEngine";
import * as CryptoJS from "crypto-js";
import { loadAllToDoLists } from "../toDoListHandler/Persistence/toDoListPersistence";
import SecurityLevel from "../../enums/SecurityLevel.enum";
import { ignoredKeys } from "../../config/toIgnoreKeys";

let deviceId = "first-device";
vi.mock("@capacitor/device", () => ({
  Device: { getId: async () => ({ identifier: deviceId }) },
}));

const PASSWORD = "made-up-password-hash";
const t = (key: string) => key;

const list = (title: string) =>
  JSON.stringify({ title, content: `${title} äöü`, date: "2026-01-01", toDoItem: [] });

// a fresh installation after the welcome screens
const install = async (level: SecurityLevel) => {
  localStorage.clear();
  localStorage.setItem("securityLevel", level);
  localStorage.setItem("welcomeScreenDone", "true");
  localStorage.setItem("i18nextLng", "de");
  if (level === SecurityLevel.Low) {
    localStorage.setItem(
      "securityLevelReallyLow",
      await encrypt("securePlänner", "device")
    );
  } else {
    localStorage.setItem("justOnePassword", "false");
  }
};

const addList = async (key: string, title: string) => {
  const low = localStorage.getItem("securityLevel") === SecurityLevel.Low;
  localStorage.setItem(key, low ? list(title) : await encrypt(list(title), PASSWORD));
};

// what versions up to 1.8.0 wrote: every stored key, settings included
const oldExport = async () => {
  let notes = "";
  for (const key of Object.keys(localStorage)) {
    notes += ` ${key}*_*_* ${await makeReadyForExport(localStorage.getItem(key)!)}*_*_*`;
  }
  return notes;
};

const storage = () => JSON.stringify(Object.entries(localStorage).sort());
const settings = () =>
  JSON.stringify(ignoredKeys.map((key) => [key, localStorage.getItem(key)]));
const titles = async () =>
  (await loadAllToDoLists(PASSWORD)).map(([note]) => note.title).sort();

const importFile = (content: string) =>
  handleFileChangeTranslation(
    {
      target: { files: [new File([content], "notes.txt", { type: "text/plain" })] },
    } as unknown as React.ChangeEvent<HTMLInputElement>,
    t
  );

describe("export and import", () => {
  let alerts: string[];
  let confirms: string[];
  let answer: (message: string) => boolean;

  beforeEach(() => {
    deviceId = "first-device";
    alerts = [];
    confirms = [];
    answer = () => true;
    vi.spyOn(window, "alert").mockImplementation((message) => {
      alerts.push(String(message));
    });
    vi.spyOn(window, "confirm").mockImplementation((message) => {
      confirms.push(String(message));
      return answer(String(message));
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("exports lists and the level, no settings", async () => {
    await install(SecurityLevel.Medium);
    await addList("1", "Eins");

    const content = await buildExportContent();
    const parts = content.trim().split("*_*_*");
    const keys = parts.filter((_, i) => i % 2 === 0).map((key) => key.trim()).filter(Boolean);

    expect(keys).toEqual(["1", "exportSecurityLevel"]);
    expect(readExportValue(parts[3].trim())).toBe("Medium");
  });

  it.each([
    [SecurityLevel.Low, SecurityLevel.Low],
    [SecurityLevel.Medium, SecurityLevel.Medium],
    [SecurityLevel.High, SecurityLevel.High],
    [SecurityLevel.High, SecurityLevel.Highest],
    [SecurityLevel.Highest, SecurityLevel.High],
  ])("moves lists from %s to %s on another device", async (from, to) => {
    await install(from);
    await addList("1", "Eins");
    await addList("2", "Zwei");
    const content = await buildExportContent();

    deviceId = "second-device";
    await install(to);
    const before = settings();
    await importFile(content);

    expect(alerts).toEqual(["settings_Dialog_ImportSuccessful"]);
    expect(await titles()).toEqual(["Eins", "Zwei"]);
    expect(settings()).toBe(before);
    expect(localStorage.getItem("exportSecurityLevel")).toBeNull();
  });

  const mismatches: [SecurityLevel, SecurityLevel, string][] = [
    [SecurityLevel.Low, SecurityLevel.Medium, "welcomeScreen4_Option1"],
    [SecurityLevel.Low, SecurityLevel.High, "welcomeScreen4_Option1"],
    [SecurityLevel.Medium, SecurityLevel.Low, "welcomeScreen4_Option2"],
    [SecurityLevel.Medium, SecurityLevel.High, "welcomeScreen4_Option2"],
    [SecurityLevel.High, SecurityLevel.Low, "welcomeScreen4_Option3"],
    [SecurityLevel.High, SecurityLevel.Medium, "welcomeScreen4_Option3"],
  ];

  it.each(mismatches)("imports nothing from %s into %s", async (from, to, name) => {
    await install(from);
    await addList("1", "Eins");
    const content = await buildExportContent();

    await install(to);
    await addList("1", "Hier");
    const before = storage();
    await importFile(content);

    expect(storage()).toBe(before);
    expect(alerts).toEqual([`settings_Dialog_ImportWrongLevel\n${name}`]);
  });

  describe("files of older versions", () => {
    it.each([SecurityLevel.Low, SecurityLevel.Medium, SecurityLevel.High])(
      "%s: keeps settings and existing lists, adds differing ones as copy",
      async (level) => {
        await install(level);
        await addList("1", "Eins");
        await addList("2", "Zwei");
        const content = await oldExport();

        await addList("1", "Eins geändert");
        const before = settings();
        const unchanged = localStorage.getItem("2");
        await importFile(content);

        expect(confirms).toContain("settings_Dialog_ImportOldFile");
        expect(alerts).toEqual(["settings_Dialog_ImportSuccessful"]);
        expect(await titles()).toEqual(["Eins", "Eins geändert", "Zwei"]);
        expect(localStorage.getItem("2")).toBe(unchanged);
        expect(settings()).toBe(before);

        // importing the same file again adds nothing
        const after = storage();
        await importFile(content);
        expect(storage()).toBe(after);
      }
    );

    it("restores lists on a new device without overwriting its settings", async () => {
      await install(SecurityLevel.High);
      await addList("1", "Eins");
      const content = await oldExport();

      deviceId = "second-device";
      await install(SecurityLevel.High);
      const before = settings();
      await importFile(content);

      expect(await titles()).toEqual(["Eins"]);
      expect(settings()).toBe(before);
      expect(await decryptFromStorage(PASSWORD, "1")).toBe(list("Eins"));
    });

    it("writes nothing when the warning is declined", async () => {
      await install(SecurityLevel.High);
      await addList("1", "Eins");
      const content = await oldExport();
      await install(SecurityLevel.High);
      const before = storage();

      answer = (message) => message !== "settings_Dialog_ImportOldFile";
      await importFile(content);

      expect(storage()).toBe(before);
      expect(alerts).toEqual([]);
    });

    it.each([
      [SecurityLevel.Low, SecurityLevel.High, "welcomeScreen4_Option1"],
      [SecurityLevel.High, SecurityLevel.Low, "welcomeScreen4_Option2\nwelcomeScreen4_Option3"],
      [SecurityLevel.Medium, SecurityLevel.Low, "welcomeScreen4_Option2\nwelcomeScreen4_Option3"],
    ])("imports nothing from a %s file into %s", async (from, to, name) => {
      await install(from);
      await addList("1", "Eins");
      const content = await oldExport();
      await install(to);
      const before = storage();

      await importFile(content);

      expect(storage()).toBe(before);
      expect(alerts).toEqual([`settings_Dialog_ImportWrongLevel\n${name}`]);
    });

    it("ignores a level entry that an old version only passed on", async () => {
      // 1.8.0 imported a High file while set to Medium, then exported again
      await install(SecurityLevel.Medium);
      await addList("1", "Eins");
      localStorage.setItem(
        "exportSecurityLevel",
        CryptoJS.TripleDES.encrypt("High", await getDeviceIdHash()).toString()
      );
      const content = await oldExport();

      await install(SecurityLevel.Medium);
      await importFile(content);

      expect(confirms).toContain("settings_Dialog_ImportOldFile");
      expect(alerts).toEqual(["settings_Dialog_ImportSuccessful"]);
      expect(await titles()).toEqual(["Eins"]);
      expect(localStorage.getItem("exportSecurityLevel")).toBeNull();
    });

    it("adds several copies although they arrive in the same millisecond", async () => {
      await install(SecurityLevel.High);
      await addList("1", "Eins");
      await addList("2", "Zwei");
      const content = await oldExport();
      await addList("1", "Eins neu");
      await addList("2", "Zwei neu");

      vi.spyOn(Date, "now").mockReturnValue(1000);
      await importFile(content);

      expect(await titles()).toEqual(["Eins", "Eins neu", "Zwei", "Zwei neu"]);
      expect(localStorage.getItem("1000")).not.toBeNull();
      expect(localStorage.getItem("1001")).not.toBeNull();
    });
  });

  // up to 1.8.0 Low stored an imported protected list as it was
  it("takes over only the lists of the level of the file", async () => {
    await install(SecurityLevel.Low);
    await addList("1", "Eins");
    localStorage.setItem("2", "bGlzdA==::0a0b::0c0d");
    const content = await buildExportContent();
    expect(content).toContain(" 2*_*_*");

    await install(SecurityLevel.Low);
    await importFile(content);

    expect(localStorage.getItem("1")).toBe(list("Eins"));
    expect(localStorage.getItem("2")).toBeNull();
  });

  it("claims no level when none is stored", async () => {
    await install(SecurityLevel.Medium);
    await addList("1", "Eins");
    localStorage.removeItem("securityLevel");

    expect(await buildExportContent()).not.toContain("exportSecurityLevel");
  });

  it("asks for a restart when no level is set here", async () => {
    await install(SecurityLevel.Medium);
    await addList("1", "Eins");
    const content = await buildExportContent();
    localStorage.clear(); // "delete all notes"

    await importFile(content);

    expect(localStorage).toHaveLength(0);
    expect(alerts).toEqual([
      "settings_Dialog_ImportNoLevel\nwelcomeScreen4_Option2",
    ]);
  });

  it("accepts cipher text that happens to spell a forbidden word", async () => {
    await install(SecurityLevel.High);
    const spelled = "U2FsdGVkX1evalexec" + "A".repeat(14);

    await expect(makeReadyForImport(spelled)).resolves.toBeTruthy();
    await expect(makeReadyForImport(`${makeExportValue("x")}<script>`)).rejects.toThrow();
  });

  it("does not show a level entry stored by an older version as a list", async () => {
    await install(SecurityLevel.Low);
    localStorage.setItem("exportSecurityLevel", "Low");
    await addList("1", "Eins");

    expect(await titles()).toEqual(["Eins"]);
    expect(await buildExportContent()).not.toMatch(/exportSecurityLevel.*exportSecurityLevel/s);
  });

  it.each([
    ["some other text file", "Einkaufsliste: Milch"],
    ["a file with other separators", "a*_*_* b*_*_*"],
    ["a truncated export", ""],
  ])("rejects %s without writing", async (kind, text) => {
    await install(SecurityLevel.High);
    await addList("1", "Eins");
    let content = text;
    if (kind === "a truncated export") {
      // cut inside the last key, everything before it is intact
      const full = await buildExportContent();
      content = full.slice(0, full.indexOf("exportSecurityLevel") + 6);
    }
    const before = storage();

    await importFile(content);

    expect(storage()).toBe(before);
    expect(alerts).toEqual(["settings_Dialog_ImportInvalidFile"]);
  });

  it("writes nothing at all when one list is refused", async () => {
    await install(SecurityLevel.High);
    await addList("1", "Eins");
    await addList("2", "Zwei");
    // text behind the padding does not change what the value decrypts to
    const content = (await buildExportContent()).replace(
      /( 2\*_\*_\* [^*]+)/,
      "$1=<script>"
    );
    await install(SecurityLevel.High);
    const before = storage();

    await importFile(content);

    expect(storage()).toBe(before);
    // only the refusal, no success message
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).not.toBe("settings_Dialog_ImportSuccessful");
  });
});
