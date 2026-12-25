const trialFlag = async () => {
  vi.resetModules();
  return (await import("./featureFlags")).featureFlag_IsTrialVersion;
};

describe("trial switch", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is off in a normal build", async () => {
    vi.stubEnv("VITE_TRIAL", undefined);
    expect(await trialFlag()).toBe(false);
  });

  it("is on only for VITE_TRIAL=true", async () => {
    vi.stubEnv("VITE_TRIAL", "true");
    expect(await trialFlag()).toBe(true);

    vi.stubEnv("VITE_TRIAL", "false");
    expect(await trialFlag()).toBe(false);
  });
});
