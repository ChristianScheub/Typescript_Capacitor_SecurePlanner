const featureFlag_HighestSec: boolean = false; //Planned function in future
const featureFlag_DebugShowAllSettings: boolean = false; //Show every setting in the settings page even without login

const featureFlag_Debug_AllLogs: boolean = false; //Show all logs in the console
const featureFlag_Debug_Errors: boolean = false; //Show all errors in the console

const featureFlag_newWelcomeScreen: boolean = true; //If false no welcome screen will be shown

const featureFlag_IsTrialVersion: boolean = import.meta.env.VITE_TRIAL === "true"; //If true the app is in trial version, set by the trial build (VITE_TRIAL=true)

export { featureFlag_HighestSec,featureFlag_DebugShowAllSettings,featureFlag_newWelcomeScreen,featureFlag_Debug_AllLogs,featureFlag_Debug_Errors,featureFlag_IsTrialVersion };