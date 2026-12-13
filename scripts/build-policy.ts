type Profile = {
  channel?: string;
  env?: { EXPO_PUBLIC_WIRIQ_FIELD_TEST?: string };
};

// The public CLI always checks the shipping profile. The EAS hook additionally
// verifies the effective flag, after the build environment has been resolved.
export function checkBuildProfile(
  profiles: Record<string, Profile>,
  environment: Readonly<Record<string, string | undefined>>,
  easHook: boolean,
) {
  const name = easHook ? environment.EAS_BUILD_PROFILE : "production";
  const errors: string[] = [];
  if (!name && environment.EAS_BUILD === "true") errors.push("Missing EAS build profile.");
  if (name !== "production" && name !== "fieldtest") return { publicRelease: false, errors };

  const profile = profiles[name];
  const publicRelease = name === "production";
  const expected = publicRelease ? "0" : "1";
  if (profile?.channel !== name) errors.push(`The ${name} profile must use the ${name} update channel.`);
  if (profile?.env?.EXPO_PUBLIC_WIRIQ_FIELD_TEST !== expected) {
    errors.push(`Set EXPO_PUBLIC_WIRIQ_FIELD_TEST=${expected} in the ${name} profile.`);
  }
  const flag = environment.EXPO_PUBLIC_WIRIQ_FIELD_TEST;
  if ((easHook || flag !== undefined) && flag !== expected) {
    errors.push(`The effective field-test flag does not match the ${name} build.`);
  }
  return { publicRelease, errors };
}
