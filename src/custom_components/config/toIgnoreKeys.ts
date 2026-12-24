//Entry of an export file that names the security level it was written with. Never a list.
//Older app versions store it like any other entry when they import such a file.
export const SECURITY_LEVEL_ENTRY = "exportSecurityLevel";

//The Keys which should be ignored and maybe set already (i18nextLng, capuid are web only so not smartphone relevant)
export const ignoredKeys = [
    "welcomeScreenDone",
    "i18nextLng",
    "_capuid",
    "fingerprintSet",
    "securityLevelReallyLow",
    "securityLevel",
    "justOnePassword2",
    "justOnePassword",
    "loglevel",
    SECURITY_LEVEL_ENTRY
  ];